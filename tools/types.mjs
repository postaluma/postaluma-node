// Writes src/types.ts from the API's own description, and keeps that
// description beside it for the tests:
//   npm run types                  from the live API
//   npm run types -- file.json     from a file
//   npm run types:check            only says whether something changed
import { readFileSync, writeFileSync } from 'node:fs';
import { format } from 'prettier';

const LIVE = 'https://api.postaluma.com/v1/openapi.json';
const KEPT = new URL('../openapi.json', import.meta.url);
const TYPES = new URL('../src/types.ts', import.meta.url);

const words = process.argv.slice(2);
const isCheck = words.includes('--check');
const file = words.find((word) => !word.startsWith('--'));
const api = file
  ? JSON.parse(readFileSync(file, 'utf8'))
  : await (await fetch(LIVE)).json();

const operations = {};
for (const methods of Object.values(api.paths))
  for (const [method, one] of Object.entries(methods))
    if (method !== 'parameters') operations[one.operationId] = one;

const jsonOf = (part) => part?.content?.['application/json']?.schema;
const answerOf = ({ responses }) => jsonOf(responses[200] ?? responses[201]);
const { properties: inPost } = answerOf(operations.getPost).properties.post;
const inNew = jsonOf(operations.createPost.requestBody).properties;
const inChannels = answerOf(operations.listChannels).properties;
const result = answerOf(operations.getResults).properties.channels.items;

/** What gets a name of its own. The rest is written where it's used. */
const NAMED = {
  Channel: inChannels.channels.items,
  ChannelSet: inChannels.channel_sets.items,
  Post: answerOf(operations.getPost).properties.post,
  PostChannel: inPost.channels.items,
  PostMedia: inPost.media.items,
  Note: answerOf(operations.createPost).properties.notes.items,
  NewPostChannel: inNew.channels.items,
  ChannelOptions: inNew.channels.items.properties.options,
  NewPostMedia: inNew.media.items,
  Media: answerOf(operations.addMedia).properties.media,
  ChannelResult: result,
  TopPost: result.properties.top_posts.items,
  Comment: answerOf(operations.readComments).properties.comments.items,
  Song: answerOf(operations.findSongs).properties.songs.items,
  Webhook: answerOf(operations.addWebhook).properties.webhook,
};
const shape = ({ description, ...schema }) => JSON.stringify(schema);
const nameOf = new Map(
  Object.entries(NAMED).map(([name, schema]) => [shape(schema), name]),
);

const about = (text) =>
  text ? `/** ${text.replaceAll('*/', '* /').replaceAll('\n', ' ')} */\n` : '';

const typeOf = (schema, isItself = false) => {
  const name = !isItself && nameOf.get(shape(schema));
  if (name) return name;
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  const kinds = [schema.type].flat().map((type) => {
    if (type === 'array') return `Array<${typeOf(schema.items)}>`;
    if (type === 'integer') return 'number';
    if (type !== 'object') return type;
    if (!schema.properties) return 'Record<string, unknown>';
    const fields = Object.entries(schema.properties).map(
      ([key, value]) =>
        `${about(value.description)}${key}${
          schema.required?.includes(key) ? '' : '?'
        }: ${typeOf(value)};`,
    );
    return `{\n${fields.join('\n')}\n}`;
  });
  return kinds.join(' | ');
};

const say = (name, schema, text = schema.description) =>
  `${about(text)}export type ${name} = ${typeOf(schema, name in NAMED)};\n`;
const parts = Object.entries(NAMED).map(([name, schema]) => say(name, schema));
for (const [id, one] of Object.entries(operations)) {
  const name = id[0].toUpperCase() + id.slice(1);
  const asked = (one.parameters ?? []).filter((p) => p.in === 'query');
  if (asked.length) {
    const properties = Object.fromEntries(
      asked.map(({ name: key, description, schema }) => [
        key,
        { ...schema, description },
      ]),
    );
    const required = asked.filter((p) => p.required).map((p) => p.name);
    parts.push(
      say(
        `${name}Query`,
        { type: 'object', properties, required },
        one.summary,
      ),
    );
  }
  const body = jsonOf(one.requestBody);
  if (body) parts.push(say(`${name}Body`, body, one.summary));
  parts.push(say(`${name}Answer`, answerOf(one), one.summary));
}
parts.push(
  say(
    'WebhookEvent',
    jsonOf(api.webhooks['post.finished'].post.requestBody),
    'What a webhook gets once a post is finished.',
  ),
);

const types = await format(
  `// Written by tools/types.mjs from the API's description. Change nothing here.\n\n${parts.join(
    '\n',
  )}`,
  { parser: 'typescript', singleQuote: true },
);
const kept = `${JSON.stringify(api, null, 1)}\n`;

if (isCheck) {
  const isSame =
    readFileSync(TYPES, 'utf8') === types &&
    readFileSync(KEPT, 'utf8') === kept;
  console.log(isSame ? 'The types fit the API.' : 'Run: npm run types');
  process.exit(isSame ? 0 : 1);
}
writeFileSync(TYPES, types);
writeFileSync(KEPT, kept);
console.log(`${Object.keys(operations).length} calls, ${parts.length} types`);
