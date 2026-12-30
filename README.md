# Postaluma for Node.js and the terminal

Plan and publish social media posts from your own code, a script or GitHub Actions, with [Postaluma](https://postaluma.com). One package has both: a client for Node.js and the command `postaluma`.

```bash
npx postaluma post "The winter blend is back" --to bluesky,mastodon --time next
```

**Networks:** Bluesky, Mastodon, Telegram, Discord, WordPress, Ghost, Dev.to and [more](https://postaluma.com/networks).

> **Keep your key on a server.** It can publish on your channels, so it never belongs in a web page, an app you give to others, or your repository.

## Get a key

1. [Make an account](https://app.postaluma.com/register) and connect a channel. The free plan has 3 accounts and 30 posts a month.
2. In **Settings → Features**, switch on “API and webhooks”.
3. In **Settings → API**, press “New key”.

It needs Node.js 22 or newer, and brings no other packages with it.

## In the terminal

```bash
npx postaluma login
npx postaluma channels
npx postaluma post "The winter blend is back" --to bluesky
```

The last one saves a draft. **Nothing goes out unless you give a time.**

| Command | What it does |
| --- | --- |
| `login`, `logout` | Keeps your key on this computer, or forgets it |
| `channels` | Your channels, their ids, and which need reconnecting |
| `post "Text" --to NAMES` | Saves a draft, or plans a post with `--time` |
| `posts`, `posts ID` | Your posts, or one of them |
| `delete ID` | Deletes a draft or a planned post |
| `results` | How your posts did |

For `post`:

| Add | For |
| --- | --- |
| `--to bluesky,telegram` | Where it goes: networks, names or ids of channels, or `all` |
| `--time next` | Your next free posting time. Also `now`, or `2027-01-15T09:00` in your project’s time zone |
| `--media cup.jpg` | A file or an https address. Several times for several files |
| `--alt "A cup"` | What the picture shows, in the order of `--media` |
| `--file notes.md` | The text from a file. `-` takes it from a pipe |
| `--check` | Would the networks take it? Saves nothing |
| `--wait` | With `--time now`: waits until it’s out, and fails if a channel failed |
| `--request-id release-7` | The same one again makes no second post |

**In scripts:** set `POSTALUMA_KEY` instead of `login`. Add `--json` for the API’s whole answer. The answer goes to stdout and everything else to stderr. The exit code is 0 when it worked, otherwise 1. It never waits for a person who isn’t there.

### A draft for every release on GitHub

[examples/post-on-release.yml](https://github.com/postaluma/postaluma-node/blob/main/examples/post-on-release.yml) does it with one command:

```yaml
- run: npx --yes postaluma@0 post "$TEXT" --to all --request-id "release-$RELEASE"
```

## In Node.js

```bash
npm install postaluma
```

```js
import { Postaluma } from 'postaluma';

const postaluma = new Postaluma({ key: process.env.POSTALUMA_KEY });

const { channels } = await postaluma.channels.list();
const { media } = await postaluma.media.upload('./latte.jpg');
const { post } = await postaluma.posts.create({
  text: 'The winter blend is back',
  channels: [{ id: channels[0].id }],
  media: [{ id: media.id, alt: 'A latte on a red table' }],
  time: 'next',
});
console.log(post.status, post.time);
```

Without a `time` it’s a draft. Every answer is the API’s own, and all fields have types with a description. [What each field means](https://postaluma.com/docs/api-reference)

| Call | What it does |
| --- | --- |
| `channels.list()` | Your channels, what each network takes, your free posting times |
| `posts.check(post)` | Would the networks take it? Saves nothing |
| `posts.create(post)` | A draft or a planned post |
| `posts.list(query)`, `posts.get(id)` | Your posts, or one |
| `posts.update(id, changes)`, `posts.delete(id)` | Changes, moves or deletes one that isn’t out yet |
| `posts.wait(id)` | Waits until every channel is finished |
| `posts.comments(id)`, `posts.suggestAnswers(id, …)` | What people wrote, and answers for you to send in the app |
| `posts.share(ids)` | A link where a client sees the posts and comments |
| `media.upload(file)`, `media.addFromUrl(url)` | Adds an image or a video. A large file is streamed |
| `results.get(query)`, `comments.list(query)` | What did best, and posts with comments |
| `songs.find(query)` | Songs for an Instagram reel |
| `linkPage.get()`, `linkPage.update(changes)` | Your link page |
| `webhooks.list()`, `.add(url)`, `.delete(id)` | Addresses that hear when a post is finished |

### No post twice

When the connection breaks or Postaluma is busy, the client tries again up to four times, for about a minute. `posts.create` sends the same `Idempotency-Key` each time, so there is only one post. For a script that may be started again, give a key of your own:

```js
await postaluma.posts.create(post, { idempotencyKey: 'article-812' });
```

What would happen twice, such as adding a webhook, isn’t repeated. Then the error says that it may have worked. `new Postaluma({ key, waits: [] })` never tries again.

### Errors

```js
import { PostalumaError } from 'postaluma';

try {
  await postaluma.posts.create(post);
} catch (error) {
  if (error instanceof PostalumaError) console.error(error.status, error.message);
}
```

The message says in plain words what to do. If a network would refuse the post, nothing is saved. `status` is missing when no answer came.

### Webhooks

```js
import { verifyWebhook } from 'postaluma';

// `body` is the text exactly as it arrived. Throws if it isn’t from Postaluma.
const { type, data } = verifyWebhook(request.headers, body, process.env.POSTALUMA_WEBHOOK_SECRET);
if (type === 'post.finished') console.log(data.post.status);
```

A test from the settings has the type `test` and no post. [More about webhooks](https://postaluma.com/docs/webhooks)

## Good to know

- It sends nothing anywhere but to the Postaluma API: no statistics, no look for updates.
- 120 requests a minute, 300 files an hour.

Questions: [open an issue](https://github.com/postaluma/postaluma-node/issues) or write to support@postaluma.com.

[MIT](LICENSE)
