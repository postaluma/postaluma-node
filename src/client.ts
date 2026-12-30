import { randomUUID } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { PostalumaError } from './error.js';
import { type Call, type Connection, request } from './request.js';
import type * as Api from './types.js';

export interface PostalumaOptions {
  /** From Settings → API. Without it, `POSTALUMA_KEY` from the environment. */
  key?: string | undefined;
  /** Another address of the API, for tests. */
  url?: string | undefined;
  /**
   * Milliseconds to wait before each further try, when Postaluma is busy or
   * the connection breaks. `[]`: never try again.
   */
  waits?: readonly number[] | undefined;
}

export interface WaitOptions {
  /** How long to wait at most, 15 minutes when left out. */
  timeoutMs?: number;
  /** How often to look, every 3 seconds when left out. */
  everyMs?: number;
}

const API = 'https://api.postaluma.com';
/** More than a minute together: that's how long the API stays busy for one key. */
const WAITS = [1_000, 4_000, 15_000, 45_000];
const MINUTE = 60_000;
/** Files are sent, or fetched by Postaluma, before the answer comes. */
const WITH_FILES_MS = 30 * MINUTE;
/** Asked twice, these would mean another time, or a post that is out already. */
const MOVING_TIMES = ['now', 'next'];

const id = encodeURIComponent;
const hasFiles = ({ media }: { media?: Array<Api.NewPostMedia> }) =>
  !!media?.some(({ url }) => url);

/** What a header can hold. Anything else would look like a broken connection. */
const isPlain = (text: unknown) =>
  typeof text === 'string' &&
  /^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(text);

const openFile = async (path: string): Promise<Blob> => {
  try {
    if (!(await stat(path)).isFile()) throw new Error('Not a file');
    return await openAsBlob(path);
  } catch (cause) {
    throw new PostalumaError(`Can’t read ${path}`, { cause });
  }
};

/** Your Postaluma project, for code on a server. Keep the key out of web pages. */
export class Postaluma {
  readonly #connection: Connection;

  constructor(options: PostalumaOptions = {}) {
    const key = (options.key ?? process.env['POSTALUMA_KEY'])?.trim();
    if (!key) {
      throw new PostalumaError(
        'The key is missing. Make one in Postaluma under Settings → API, and give it as `key` or POSTALUMA_KEY',
      );
    }
    if (!isPlain(key)) {
      throw new PostalumaError('This isn’t a key from Settings → API');
    }
    const url = options.url ?? process.env['POSTALUMA_API'] ?? API;
    this.#connection = {
      key,
      url: url.replace(/\/+$/, ''),
      waits: options.waits ?? WAITS,
    };
  }

  #ask<T>(path: string, call?: Call): Promise<T> {
    return request<T>(this.#connection, path, call);
  }

  readonly channels = {
    /** Your channels, what each network takes, and your free posting times. */
    list: () => this.#ask<Api.ListChannelsAnswer>('/channels'),
  };

  readonly posts = {
    /** Would the networks take it? Saves nothing. */
    check: (post: Api.CheckPostBody) =>
      this.#ask<Api.CheckPostAnswer>('/posts/check', {
        method: 'POST',
        json: post,
      }),

    /**
     * A draft, or with a `time` a planned post. It's never made twice, also
     * when the connection breaks. For a script that may be started again, give
     * an `idempotencyKey` of your own, such as the number of the article.
     */
    create: async (
      post: Api.CreatePostBody,
      { idempotencyKey = randomUUID() }: { idempotencyKey?: string } = {},
    ): Promise<Api.CreatePostAnswer> => {
      // Left out without a word, a second try would make a second post.
      if (!isPlain(idempotencyKey)) {
        throw new PostalumaError(
          'The idempotency key is empty, or has other signs than plain letters, numbers and punctuation',
        );
      }
      return this.#ask<Api.CreatePostAnswer>('/posts', {
        method: 'POST',
        json: post,
        idempotencyKey,
        ...(hasFiles(post) ? { timeoutMs: WITH_FILES_MS } : {}),
      });
    },

    list: (query?: Api.ListPostsQuery) =>
      this.#ask<Api.ListPostsAnswer>('/posts', { query }),

    get: (postId: string) =>
      this.#ask<Api.GetPostAnswer>(`/posts/${id(postId)}`),

    /** Changes only what you give. With only a `time`, the post moves. */
    update: (postId: string, changes: Api.UpdatePostBody) =>
      this.#ask<Api.UpdatePostAnswer>(`/posts/${id(postId)}`, {
        method: 'PATCH',
        json: changes,
        isOnce: MOVING_TIMES.includes(changes.time ?? '') || hasFiles(changes),
        ...(hasFiles(changes) ? { timeoutMs: WITH_FILES_MS } : {}),
      }),

    delete: (postId: string) =>
      this.#ask<Api.DeletePostAnswer>(`/posts/${id(postId)}`, {
        method: 'DELETE',
        isOnce: true,
      }),

    /**
     * Waits until every channel is finished, and gives you the post. Look at
     * its `status`: `published`, `partial` or `failed`.
     */
    wait: async (
      postId: string,
      { timeoutMs = 15 * MINUTE, everyMs = 3_000 }: WaitOptions = {},
    ): Promise<Api.GetPostAnswer> => {
      const end = Date.now() + timeoutMs;
      for (;;) {
        const answer = await this.posts.get(postId);
        const { status } = answer.post;
        if (status === 'draft') {
          throw new PostalumaError('This post is a draft, so it won’t go out');
        }
        if (status !== 'scheduled' && status !== 'publishing') return answer;
        if (Date.now() + everyMs > end) {
          throw new PostalumaError(`The post isn’t finished yet: ${status}`);
        }
        await sleep(everyMs);
      }
    },

    /** What people wrote under a published post, the latest first. */
    comments: (postId: string, query?: Api.ReadCommentsQuery) =>
      this.#ask<Api.ReadCommentsAnswer>(`/posts/${id(postId)}/comments`, {
        query,
      }),

    /** Puts answers under comments in the app. A person sends them there. */
    suggestAnswers: (postId: string, answers: Api.SuggestAnswersBody) =>
      this.#ask<Api.SuggestAnswersAnswer>(`/posts/${id(postId)}/answers`, {
        method: 'POST',
        json: answers,
        isOnce: true,
      }),

    /** A link where a client sees the posts and comments, without an account. */
    share: (postIds: Array<string>) =>
      this.#ask<Api.SharePostsAnswer>('/share', {
        method: 'POST',
        json: { post_ids: postIds } satisfies Api.SharePostsBody,
        isOnce: true,
      }),
  };

  readonly media = {
    /**
     * Sends an image or a video: the path of a file, or what's in it. A file
     * from the disk is streamed, so a large video needs no memory.
     */
    upload: async (
      file: string | Blob | Uint8Array<ArrayBuffer>,
      { name }: { name?: string } = {},
    ): Promise<Api.AddMediaAnswer> => {
      const blob =
        typeof file === 'string'
          ? await openFile(file)
          : file instanceof Blob
            ? file
            : new Blob([file]);
      const fileName =
        name ??
        (typeof file === 'string'
          ? basename(file)
          : file instanceof File
            ? file.name
            : 'file');
      return this.#ask<Api.AddMediaAnswer>('/media', {
        method: 'POST',
        form: async () => {
          const form = new FormData();
          form.append('file', blob, fileName);
          return form;
        },
        timeoutMs: WITH_FILES_MS,
      });
    },

    /** The public https address of the file itself. Postaluma fetches it. */
    addFromUrl: (url: string, { name }: { name?: string } = {}) =>
      this.#ask<Api.AddMediaAnswer>('/media', {
        method: 'POST',
        json: {
          url,
          ...(name === undefined ? {} : { name }),
        } satisfies Api.AddMediaBody,
        timeoutMs: WITH_FILES_MS,
      }),
  };

  readonly results = {
    /** How the posts of the last 7, 30 or 90 days did on each channel. */
    get: (query?: Api.GetResultsQuery) =>
      this.#ask<Api.GetResultsAnswer>('/results', { query }),
  };

  readonly comments = {
    /** The posts people wrote under. `posts.comments` has what they wrote. */
    list: (query?: Api.ListCommentsQuery) =>
      this.#ask<Api.ListCommentsAnswer>('/comments', { query }),
  };

  readonly songs = {
    /** Songs from Instagram's library, for a reel. */
    find: (query?: Api.FindSongsQuery) =>
      this.#ask<Api.FindSongsAnswer>('/songs', { query }),
  };

  readonly linkPage = {
    get: () => this.#ask<Api.GetLinkPageAnswer>('/link-page'),
    /** `links` replaces all of them, so send those that stay as well. */
    update: (changes: Api.UpdateLinkPageBody) =>
      this.#ask<Api.UpdateLinkPageAnswer>('/link-page', {
        method: 'PATCH',
        json: changes,
      }),
  };

  readonly webhooks = {
    list: () => this.#ask<Api.ListWebhooksAnswer>('/webhooks'),
    /** Keep the `secret` from the answer: you only see it this once. */
    add: (url: string) =>
      this.#ask<Api.AddWebhookAnswer>('/webhooks', {
        method: 'POST',
        json: { url } satisfies Api.AddWebhookBody,
        isOnce: true,
      }),
    delete: (webhookId: string) =>
      this.#ask<Api.DeleteWebhookAnswer>(`/webhooks/${id(webhookId)}`, {
        method: 'DELETE',
        isOnce: true,
      }),
  };
}
