import assert from 'node:assert/strict';
import test from 'node:test';

import { buildKnockSystem, parseKnockReply } from './index.js';

test('敲门解析：四种标记分别映射到想叫的人', () => {
  assert.deepEqual(parseKnockReply('【叫小鲸】\n@小鲸 现在在忙吗'), {
    action: 'knock', marker: '叫小鲸', targets: ['peer'], body: '@小鲸 现在在忙吗',
  });
  assert.deepEqual(parseKnockReply('【叫主人】\r\n@主人 我这边有件小事想说'), {
    action: 'knock', marker: '叫主人', targets: ['owner'], body: '@主人 我这边有件小事想说',
  });
  assert.deepEqual(parseKnockReply('【叫你们】\n@小鲸 @主人 晚上好呀'), {
    action: 'knock', marker: '叫你们', targets: ['peer', 'owner'], body: '@小鲸 @主人 晚上好呀',
  });
  assert.deepEqual(parseKnockReply('【叫你们】\n@主人 @小鲸 顺序不限'), {
    action: 'knock', marker: '叫你们', targets: ['peer', 'owner'], body: '@主人 @小鲸 顺序不限',
  });
  assert.deepEqual(parseKnockReply('  【 叫主人 】 \n\n  @主人 多行\n正文  '), {
    action: 'knock', marker: '叫主人', targets: ['owner'], body: '@主人 多行\n正文',
  });
  assert.deepEqual(parseKnockReply('【叫小鲸】@小鲸 同一行也认'), {
    action: 'knock', marker: '叫小鲸', targets: ['peer'], body: '@小鲸 同一行也认',
  });
});

test('敲门解析：不敲和格式不对分开，invalid 不会被当成想敲', () => {
  assert.deepEqual(parseKnockReply('不敲'), { action: 'skip' });
  assert.deepEqual(parseKnockReply('  不敲。\n'), { action: 'skip' });
  assert.deepEqual(parseKnockReply('【不敲】'), { action: 'skip' });
  assert.equal(parseKnockReply('').action, 'invalid');
  assert.match(parseKnockReply('【叫主人】').reason, /没有正文/);
  assert.match(parseKnockReply('今天不想敲，主人晚安').reason, /四种约定标记/);
  assert.equal(parseKnockReply('我想想……【叫主人】\n@主人 你好').action, 'invalid');
  assert.equal(parseKnockReply('【叫小鲸】\n@小鲸 嗨\n【叫主人】').action, 'knock');
});

test('敲门提示词：四种选择都写明，且保留人设', () => {
  const system = buildKnockSystem('你是测试人设。');
  assert.match(system, /^你是测试人设。/);
  assert.match(system, /【叫小鲸】/);
  assert.match(system, /【叫主人】/);
  assert.match(system, /【叫你们】/);
  assert.match(system, /只写「不敲」/);
  assert.match(system, /@小鲸 @主人/);
  assert.match(system, /只叫小鲸|只想叫小鲸/);
  assert.match(system, /只想叫主人/);
  assert.match(system, /两个都叫|两个都想叫/);
  assert.doesNotMatch(system, /只分两种/);
});
