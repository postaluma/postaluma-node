import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { Postaluma, PostalumaError, verifyWebhook } from 'postaluma';
import { api, inTurn, standIn } from './stand-in.mjs';

const folder = mkdtempSync(join(tmpdir(), 'postaluma-'));
after(() => rmSync(folder, { recursive: true }));
const FAST = [0, 0, 0];

const using = async (answers, work, waits = FAST) => {
  const server = await standIn(answers);
  try {
    const postaluma = new Postaluma({ key: 'test', url: server.url, waits });
    return await work(postaluma, server);
  } finally {
    await server.close();
  }
};
const busy = { status: 429, body: { error: 'Too many tries.' } };
const down = { status: 503, body: '<html>Down</html>' };
const post = { text: 'Hi', channels: [{ id: 'a' }] };

describe('Every call', () => {
  it('has a method for each address of the API', () =>
    using({}, async (p, { asked }) => {
      await p.channels.list();
      await p.posts.check(post);
      await p.posts.create(post);
      await p.posts.list({ status: ['draft', 'failed'], limit: 5 });
      await p.posts.get('1');
      await p.posts.update('1', { time: '2027-01-15T09:00' });
      await p.posts.delete('1');
      await p.posts.comments('1', { channel_id: 'a' });
      await p.posts.suggestAnswers('1', {
        answers: [{ comment_id: 'c', text: 'Thanks' }],
      });
      await p.posts.share(['1']);
      await p.media.addFromUrl('https://x.test/a.jpg', { name: 'a' });
      await p.results.get({ days: 7, channel_ids: ['a', 'b'] });
      await p.comments.list({ only_new: true });
      await p.songs.find({ channel_id: 'a', search: 'rain' });
      await p.linkPage.get();
      await p.linkPage.update({ title: 'Ember' });
      await p.webhooks.list();
      await p.webhooks.add('https://x.test');
      await p.webhooks.delete('w');

      const all = Object.values(api.paths).flatMap((methods) =>
        Object.values(methods).flatMap((one) => one.operationId ?? []),
      );
      assert.deepEqual(asked.map(({ id }) => id).sort(), all.sort());
      const query = (id) => asked.find((one) => one.id === id).query;
      assert.deepEqual(query('listPosts'), {
        status: 'draft,failed',
        limit: '5',
      });
      assert.equal(query('getResults').channel_ids, 'a,b');
    }));

  it('leaves out what wasn’t given', () =>
    using({}, async (p, { asked }) => {
      await p.posts.list({ status: [], from: undefined });
      assert.deepEqual(asked[0].query, {});
    }));

  it('keeps an id from becoming another address', () =>
    using({}, async (p, { asked }) => {
      await p.posts.get('../channels?x');
      assert.equal(asked[0].id, 'getPost');
    }));
});

describe('Files', () => {
  it('sends one from the disk with its name', () =>
    using({}, async (p, { asked }) => {
      const cup = join(folder, 'cup.jpg');
      writeFileSync(cup, 'picture');
      await p.media.upload(cup);
      await p.media.upload(Buffer.from('bytes'), { name: 'b.png' });
      await p.media.upload(new File(['f'], 'c.gif'));
      assert.match(asked[0].raw, /name="file"; filename="cup.jpg"/);
      assert.match(asked[0].raw, /picture/);
      assert.match(asked[1].raw, /filename="b.png"/);
      assert.match(asked[2].raw, /filename="c.gif"/);
    }));

  it('sends all of it again after a broken connection', () =>
    using({ addMedia: inTurn('broken', undefined) }, async (p, { asked }) => {
      const cup = join(folder, 'again.jpg');
      writeFileSync(cup, 'whole picture');
      await p.media.upload(cup);
      assert.equal(asked.length, 2);
      assert.match(asked[1].raw, /whole picture/);
    }));

  it('says which one can’t be read', () =>
    using({}, async (p) => {
      await assert.rejects(p.media.upload(join(folder, 'no.jpg')), {
        name: 'PostalumaError',
        message: /Can’t read .*no\.jpg/,
      });
      await assert.rejects(p.media.upload(folder), /Can’t read/);
    }));
});

describe('Trying again', () => {
  for (const [what, first] of Object.entries({ broken: 'broken', busy, down }))
    it(`makes one post, not two: ${what}`, () =>
      using({ createPost: inTurn(first, undefined) }, async (p, { asked }) => {
        await p.posts.create(post);
        assert.equal(asked.length, 2);
        const [a, b] = asked.map((one) => one.headers['idempotency-key']);
        assert.ok(a);
        assert.equal(a, b);
      }));

  it('takes a key of your own, and says it when all tries fail', () =>
    using({ createPost: 'broken' }, async (p, { asked }) => {
      await assert.rejects(
        p.posts.create(post, { idempotencyKey: 'article-8' }),
        { idempotencyKey: 'article-8', status: undefined },
      );
      assert.equal(asked.length, 4);
      assert.equal(asked[3].headers['idempotency-key'], 'article-8');
    }));

  it('refuses a key that would protect nothing', () =>
    using({}, async (p, { asked }) => {
      for (const idempotencyKey of ['', ' ', null, 'статья', 'a\nb'])
        await assert.rejects(p.posts.create(post, { idempotencyKey }), {
          message: /idempotency key/,
        });
      assert.equal(asked.length, 0);
      assert.throws(() => new Postaluma({ key: 'ключ' }), /isn’t a key/);
    }));

  it('never repeats what would happen twice', async () => {
    const once = {
      addWebhook: (p) => p.webhooks.add('https://x.test'),
      deleteWebhook: (p) => p.webhooks.delete('w'),
      deletePost: (p) => p.posts.delete('1'),
      updatePost: (p) => p.posts.update('1', { time: 'next' }),
      sharePosts: (p) => p.posts.share(['1']),
      suggestAnswers: (p) => p.posts.suggestAnswers('1', { answers: [] }),
    };
    for (const [id, run] of Object.entries(once)) {
      for (const first of ['broken', down])
        await using({ [id]: first }, async (p, { asked }) => {
          await assert.rejects(run(p), PostalumaError);
          assert.equal(asked.length, 1, id);
        });
      // A busy API did nothing yet.
      await using({ [id]: inTurn(busy, undefined) }, async (p, { asked }) => {
        await run(p);
        assert.equal(asked.length, 2, id);
      });
    }
  });

  it('repeats a change to a set time', () =>
    using({ updatePost: inTurn('broken', undefined) }, async (p, s) => {
      await p.posts.update('1', { time: '2027-01-15T09:00' });
      assert.equal(s.asked.length, 2);
    }));

  it('doesn’t when it was told not to', () =>
    using(
      { listChannels: busy },
      async (p, { asked }) => {
        await assert.rejects(p.channels.list(), { status: 429 });
        assert.equal(asked.length, 1);
      },
      [],
    ));

  it('doesn’t after a refusal', () =>
    using(
      { createPost: { status: 400, body: { error: 'Too long.' } } },
      async (p, { asked }) => {
        await assert.rejects(p.posts.create(post), {
          message: 'Too long.',
          status: 400,
        });
        assert.equal(asked.length, 1);
      },
    ));
});

describe('Errors', () => {
  it('never hold the key', async () => {
    const key = 'postkey_very-secret';
    const server = await standIn();
    const { url } = server;
    const p = new Postaluma({ key, url, waits: [] });
    const refused = await p.channels.list().catch((error) => error);
    assert.equal(refused.status, 401);
    await server.close();
    const broken = await p.channels.list().catch((error) => error);
    assert.match(broken.message, /can’t be reached/);
    const { inspect } = await import('node:util');
    for (const error of [refused, broken])
      assert.doesNotMatch(inspect(error, { depth: 9 }), /very-secret/);
    assert.doesNotMatch(inspect(p, { depth: 9 }), /very-secret/);
  });

  it('say where a key comes from when there is none', () => {
    const { POSTALUMA_KEY: kept } = process.env;
    delete process.env.POSTALUMA_KEY;
    try {
      assert.throws(() => new Postaluma(), /Settings → API/);
    } finally {
      if (kept !== undefined) process.env.POSTALUMA_KEY = kept;
    }
  });
});

describe('Waiting for a post', () => {
  const is = (status) => ({ post: { id: '1', status, channels: [] } });

  it('ends when every channel is finished', () =>
    using(
      { getPost: inTurn(is('scheduled'), is('publishing'), is('partial')) },
      async (p, { asked }) => {
        const { post: done } = await p.posts.wait('1', { everyMs: 1 });
        assert.equal(done.status, 'partial');
        assert.equal(asked.length, 3);
      },
    ));

  it('doesn’t wait for a draft, or for ever', () =>
    using({ getPost: inTurn(is('draft'), is('scheduled')) }, async (p) => {
      await assert.rejects(p.posts.wait('1'), /draft/);
      await assert.rejects(
        p.posts.wait('1', { everyMs: 1, timeoutMs: 20 }),
        /isn’t finished yet: scheduled/,
      );
    }));
});

describe('A webhook', () => {
  const secret = `whsec_${Buffer.from('secret').toString('base64')}`;
  const body = JSON.stringify({ type: 'post.finished', data: { post: {} } });
  const sign = (text, age = 0) => {
    const time = String(Math.floor(Date.now() / 1000) - age);
    const signature = createHmac('sha256', 'secret')
      .update(`1.${time}.${text}`)
      .digest('base64');
    return {
      'webhook-id': '1',
      'webhook-timestamp': time,
      'webhook-signature': `v1,${signature}`,
    };
  };

  it('gives what’s in a real message', () => {
    assert.equal(verifyWebhook(sign(body), body, secret).type, 'post.finished');
    const headers = new Headers(sign(body));
    const bytes = Buffer.from(body);
    assert.equal(verifyWebhook(headers, bytes, secret).type, 'post.finished');
    const both = sign(body);
    both['webhook-signature'] = `v1,bm8= ${both['webhook-signature']}`;
    assert.ok(verifyWebhook(both, body, secret));
  });

  it('refuses a forged, an old and an empty one', () => {
    const refused = (headers, text = body) =>
      assert.throws(() => verifyWebhook(headers, text, secret), PostalumaError);
    refused(sign('forged'));
    refused(sign(body, 900));
    refused(sign(body, -900));
    refused({});
    refused({ ...sign(body), 'webhook-timestamp': 'x' });
    refused({ ...sign(body), 'webhook-signature': 'v1,' });
    assert.throws(() => verifyWebhook(sign(body), body, ''), /secret/);
  });
});
