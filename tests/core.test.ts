import test from 'node:test';
import assert from 'node:assert/strict';
import { AI } from '../server/ai.ts';
import { createApi } from '../server/api.ts';
import { Cache, ApiError } from '../server/cache.ts';
import { GitHub } from '../server/github.ts';
import { extractCommands, extractExcerpts } from '../server/commands.ts';
import { parseIntent, rank, recommendation, weightsFrom } from '../server/search.ts';
import type { DocumentSource, Repository } from '../src/model.ts';
import type { RepositoryDetail } from '../src/model.ts';

const now = Date.parse('2026-11-20T12:00:00Z');
const repo: Repository = {
  id: 1, owner: 'example', name: 'python-chatbot', avatar: '', url: 'https://github.com/example/python-chatbot',
  description: 'A small Python chatbot.', stars: 135, forks: 8, watchers: 5, language: 'Python', topics: ['chatbot'], license: 'MIT',
  updatedAt: '2026-11-19T00:00:00Z', pushedAt: '2026-11-19T00:00:00Z', createdAt: '2026-09-01T00:00:00Z',
  archived: false, disabled: false, defaultBranch: 'main',
};

test('Tách ý định tìm kiếm tiếng Việt, giữ thuật ngữ kỹ thuật', () => {
  assert.deepEqual(parseIntent('Tìm dự án Python về học máy cho người mới bắt đầu'), ['python', 'machine learning']);
  assert.deepEqual(parseIntent('Find repositories for building an AI chatbot'), ['ai', 'chatbot']);
});

test('Độ liên quan và bảo trì có thể vượt kho rất nhiều sao', () => {
  const unrelated = { ...repo, name: 'old-database', language: 'C', topics: ['database'], description: 'Database',
    stars: 500_000, forks: 50_000, pushedAt: '2018-01-01T00:00:00Z' };
  const result = recommendation(repo, ['python', 'chatbot'], 85, undefined, now);
  assert.ok(result.score > recommendation(unrelated, ['python', 'chatbot'], null, undefined, now).score);
  assert.equal(result.factors.relevance, 100);
  assert.equal(recommendation(repo, [], null, undefined, now).factors.documentation, null);
  assert.ok(recommendation({ ...repo, archived: true }, ['chatbot'], 100, undefined, now).score <= 35);
});

test('Trọng số có thể cấu hình và giữ mặc định với giá trị sai', () => {
  assert.equal(weightsFrom('{"relevance":95,"forks":-3}').relevance, 95);
  assert.equal(weightsFrom('{"relevance":95,"forks":-3}').forks, 4);
  assert.equal(weightsFrom('null').activity, 20);
});

test('Xếp hạng dùng cửa sổ kỳ và loại kho đã lưu trữ', () => {
  const older = { ...repo, id: 2, pushedAt: '2026-11-04T00:00:00Z', stars: 1000 };
  const archived = { ...repo, id: 3, archived: true };
  assert.deepEqual(rank([repo, older, archived], 'week', now).map(item => item.id), [1]);
  assert.equal(rank([repo, older], 'month', now).length, 2);
  assert.equal(rank([repo], 'week', now)[0].stars, 135);
});

const source: DocumentSource = {
  file: 'README.md', url: repo.url + '/blob/main/README.md',
  text: '# Installation\n~~~bash\nnpm install\n~~~\n# Usage\n~~~sh\nnpm start\n~~~\n~~~json\n{"command":"npm stop"}\n~~~\nThis project runs locally using Node.js.',
};

test('Khối lệnh chỉ đến từ tài liệu và vẫn giữ nguồn', () => {
  assert.deepEqual(extractCommands([source]), [
    { text: 'npm install', source: source.url, kind: 'installation' },
    { text: 'npm start', source: source.url, kind: 'usage' },
  ]);
});

test('Đoạn hướng dẫn giữ văn bản và loại khối mã khỏi phần trích', () => {
  assert.deepEqual(extractExcerpts([source]), [
    { text: 'This project runs locally using Node.js.', heading: 'Usage', source: source.url, kind: 'usage' },
  ]);
});

test('Hồ sơ tải tổng quan, tính năng và hướng dẫn sử dụng từ tài liệu khi tắt AI', async () => {
  const readme = [
    '# Python Chatbot', '', '[![build](badge.svg)](actions)', '', 'Python Chatbot answers questions from a local knowledge base.',
    '', '## Tính năng', '', '- Trả lời từ tài liệu cục bộ.', '', '## Installation', '### From source',
    '~~~bash', 'pip install python-chatbot', '~~~',
  ].join('\r\n');
  const quickstart = [
    '### Python', '', 'Create a chatbot, then call it with a question.', '', '~~~python',
    'from chatbot import Chatbot', '~~~',
  ].join('\r\n');
  const file = (path: string, text: string) => Response.json({
    path, type: 'file', html_url: repo.url + '/blob/main/' + path, encoding: 'base64', content: Buffer.from(text).toString('base64'),
  });
  const api = createApi({ AI_PROVIDER: 'none' }, async input => {
    const path = new URL(String(input)).pathname.replace('/repos/example/python-chatbot', '');
    if (!path) return Response.json({
      id: repo.id, name: repo.name, owner: { login: repo.owner }, html_url: repo.url,
      default_branch: 'main', description: repo.description, private: false,
    });
    if (path === '/readme') return file('README.md', readme);
    if (path === '/contents') return Response.json(['.env.example', 'Dockerfile', 'package.json', 'requirements.txt']
      .map(path => ({ path, type: 'file' })));
    if (path === '/contents/docs') return Response.json([{ path: 'docs/QUICKSTART.md', type: 'file' }]);
    if (path === '/contents/docs/QUICKSTART.md') return file('docs/QUICKSTART.md', quickstart);
    return new Response(null, { status: 404 });
  });

  const response = await api(new Request('http://localhost/api/repos/example/python-chatbot'));
  assert.equal(response.status, 200);
  const detail = await response.json() as RepositoryDetail;
  assert.equal(detail.aiConfigured, false);
  assert.deepEqual(detail.excerpts.map(({ kind, text }) => [kind, text]), [
    ['overview', 'Python Chatbot answers questions from a local knowledge base.'],
    ['features', '- Trả lời từ tài liệu cục bộ.'],
    ['usage', 'Create a chatbot, then call it with a question.'],
  ]);
  assert.deepEqual(detail.commands, [
    { kind: 'installation', text: 'pip install python-chatbot', source: source.url },
    { kind: 'usage', text: 'from chatbot import Chatbot', source: repo.url + '/blob/main/docs/QUICKSTART.md', language: 'python' },
  ]);
});

test('Bộ đệm gộp yêu cầu đồng thời và cho thử lại sau lỗi', async () => {
  const cache = new Cache();
  let loads = 0;
  const load = async () => { loads += 1; return 42; };
  assert.deepEqual(await Promise.all([cache.get('key', 1000, load), cache.get('key', 1000, load)]), [42, 42]);
  assert.equal(loads, 1);
  await assert.rejects(cache.get('failed', 1000, () => Promise.reject(Error('failed'))));
  assert.equal(await cache.get('failed', 1000, load), 42);
});

test('GitHub trả thông tin giới hạn và chặn repository riêng tư', async () => {
  const limited = new GitHub({}, async () => new Response('', { status: 403, headers: { 'Retry-After': '60' } }));
  await assert.rejects(limited.search('python'), (error: unknown) => error instanceof ApiError && error.status === 429 && !!error.retryAt);
  const restricted = new GitHub({}, async () => Response.json({ private: true }));
  await assert.rejects(restricted.repository('example', 'private'), (error: unknown) => error instanceof ApiError && error.status === 404);
});

test('Hồ sơ công khai có thể lấy metadata tìm kiếm và README khi REST giới hạn', async () => {
  const github = new GitHub({ GITHUB_TOKEN: 'fixture-github-key' }, async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === 'raw.githubusercontent.com') {
      assert.equal(new Headers(init?.headers).has('Authorization'), false);
      return url.pathname.endsWith('/Readme.md') ? new Response(source.text) : new Response(null, { status: 404 });
    }
    if (url.pathname === '/search/repositories') {
      assert.equal(url.searchParams.get('q'), 'repo:example/python-chatbot is:public fork:true');
      return Response.json({ total_count: 1, items: [{
        id: 1, name: repo.name, owner: { login: repo.owner, avatar_url: '' }, html_url: repo.url,
        default_branch: 'main', private: false,
      }] });
    }
    return new Response(null, { status: 429 });
  });
  const found = await github.repository(repo.owner, repo.name, true);
  assert.equal(found.watchers, null);
  const docs = await github.documentation(found);
  assert.deepEqual(docs.documents, [{ ...source, file: 'Readme.md', url: repo.url + '/blob/main/Readme.md' }]);
});

test('Dịch vụ AI giữ trích đoạn có thật ở cả hai ngôn ngữ và dùng bộ đệm', async () => {
  let calls = 0;
  const ai = new AI({ AI_PROVIDER: 'openai-compatible', AI_BASE_URL: 'https://example.test/v1', AI_MODEL: 'test' },
    async () => {
      calls += 1;
      const evidence = 'This project runs locally using Node.js.';
      const content = JSON.stringify({
        vi: { overview: [{ text: 'Dự án chạy cục bộ bằng Node.js.', evidence, file: 'README.md' }] },
        en: { overview: [{ text: 'Runs locally with Node.js.', evidence, file: 'README.md' }],
          architecture: [{ text: 'Unsupported.', evidence: 'Invented supporting text.', file: 'README.md' }] },
      });
      return Response.json({ choices: [{ message: { content } }] });
    });
  const result = await ai.research([source]);
  assert.equal(result.available, true);
  assert.equal(result.notes?.vi.overview?.[0].source, source.url);
  assert.equal(result.notes?.en.architecture, undefined);
  assert.deepEqual(await ai.research([source]), result);
  assert.equal(calls, 1);
});

test('Thiếu cấu hình AI trả trạng thái dự phòng', async () => {
  assert.deepEqual(await new AI({}).research([source]), { available: false });
});

test('Gemini gửi khóa tới máy chủ Google, đọc JSON và dùng lại kết quả đã lưu', async () => {
  let calls = 0;
  const ai = new AI({ AI_PROVIDER: 'gemini', AI_API_KEY: 'fixture-key', AI_MODEL: 'gemini-3.5-flash-lite',
    AI_BASE_URL: 'https://example.test', AI_CALLS_PER_MINUTE: '1' }, async (url, init) => {
    calls += 1;
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    assert.equal(new Headers(init?.headers).get('x-goog-api-key'), 'fixture-key');
    assert.equal(init?.redirect, 'error');
    assert.equal(JSON.parse(String(init?.body)).generationConfig.maxOutputTokens, 200);
    return Response.json({ candidates: [{ content: { parts: [
      { thought: true, text: 'Nội dung nội bộ' }, { text: '{"terms":["python","chatbot"]}' },
    ] } }] });
  });
  assert.deepEqual(await ai.terms('Python chatbot'), ['python', 'chatbot']);
  assert.deepEqual(await ai.terms('Python chatbot'), ['python', 'chatbot']);
  assert.equal(await ai.terms('Python web framework'), undefined);
  assert.equal(calls, 1);
  assert.equal(new AI({ AI_PROVIDER: 'gemini', AI_MODEL: 'gemini-3.5-flash-lite' }).configured, false);
});
