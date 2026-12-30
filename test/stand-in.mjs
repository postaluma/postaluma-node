/** A server on this computer that takes only what the API's description has. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

export const api = JSON.parse(
  readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'),
);

const kindOf = (value) =>
  value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;

/** Enough of JSON Schema for what the package sends. */
const check = (schema, value, at) => {
  const kinds = [schema.type ?? []].flat();
  const kind = kindOf(value);
  assert(
    kinds.includes(kind) ||
      (kinds.includes('integer') && Number.isInteger(value)),
    `${at} is ${kind}, not ${kinds}`,
  );
  if (schema.enum) assert(schema.enum.includes(value), `${at}: ${value}`);
  if (kind === 'array')
    value.forEach((one, i) => check(schema.items, one, `${at}[${i}]`));
  if (kind !== 'object') return;
  for (const name of schema.required ?? [])
    assert(name in value, `${at}.${name} is missing`);
  for (const [name, one] of Object.entries(value)) {
    assert(schema.properties?.[name], `${at}.${name} isn’t in the API`);
    check(schema.properties[name], one, `${at}.${name}`);
  }
};

/** Something that fits a schema. */
const sample = (schema) => {
  if (schema.enum) return schema.enum[0];
  const kind = [schema.type].flat()[0];
  if (kind === 'object')
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([k, v]) => [k, sample(v)]),
    );
  if (kind === 'array') return [sample(schema.items)];
  return { string: 'text', boolean: false }[kind] ?? 1;
};

const find = (method, path) => {
  // An address without a gap comes before one with it: check, not {id}.
  const all = Object.entries(api.paths).sort(
    ([a], [b]) => a.includes('{') - b.includes('{'),
  );
  for (const [address, methods] of all) {
    const fits = new RegExp(`^${address.replace(/\{\w+\}/g, '[^/]+')}$`);
    const one = methods[method.toLowerCase()];
    if (one && fits.test(path)) return one;
  }
  return undefined;
};

/**
 * `answers[operationId]` is what it says: an object, or a function of the
 * request that may also give `{ status, body }`, or `'broken'` to hang up.
 */
export async function standIn(answers = {}) {
  const asked = [];
  const server = createServer(async (request, response) => {
    const parts = [];
    for await (const part of request) parts.push(part);
    const raw = Buffer.concat(parts);
    const say = (status, body) =>
      response
        .writeHead(status, { 'content-type': 'application/json' })
        .end(typeof body === 'string' ? body : JSON.stringify(body));
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://x');
      const operation = find(request.method, pathname);
      assert(operation, `${request.method} ${pathname} isn’t in the API`);
      if (request.headers.authorization !== 'Bearer test')
        return say(401, { error: 'This key doesn’t work.' });

      const query = Object.fromEntries(searchParams);
      const known = (operation.parameters ?? []).map(({ name }) => name);
      for (const name of Object.keys(query))
        assert(known.includes(name), `?${name} isn’t in the API`);
      const isForm = request.headers['content-type']?.startsWith('multipart/');
      const body = !isForm && raw.length ? JSON.parse(raw) : undefined;
      if (body)
        check(
          operation.requestBody.content['application/json'].schema,
          body,
          'body',
        );
      const call = {
        id: operation.operationId,
        path: decodeURIComponent(pathname),
        ...{ query, body, headers: request.headers },
        ...(isForm ? { raw: raw.toString('latin1') } : {}),
      };
      asked.push(call);

      const right = operation.responses[200] ?? operation.responses[201];
      const good = operation.responses[200] ? 200 : 201;
      const given = answers[call.id];
      const answer = typeof given === 'function' ? given(call, asked) : given;
      if (answer === 'broken') return request.socket.destroy();
      if (answer?.status && 'body' in answer)
        return say(answer.status, answer.body);
      return say(
        good,
        answer ?? sample(right.content['application/json'].schema),
      );
    } catch (error) {
      return say(400, { error: error.message });
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    asked,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((done) => server.close(done)),
  };
}

/** The second answer after the first one, and so on. The last one stays. */
export const inTurn = (...all) => {
  let i = 0;
  return () => all[Math.min(i++, all.length - 1)];
};
