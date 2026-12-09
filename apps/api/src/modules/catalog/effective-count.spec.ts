import { normalizeInstanceCount } from '@nangman/shared-types';
import { describe, expect, it } from 'vitest';

/**
 * 2단계 후속: 비용 계산/ASG-001/FARGATE-001이 공통으로 쓰는 "유효 개수" 정규화 규칙을
 * 여기서 한 번에 고정해둔다 — 순서는 내림(소수 버림) 먼저, 그다음 1 미만이면 1로 올린다.
 */
describe('normalizeInstanceCount', () => {
  it('undefined면 1로 본다', () => {
    expect(normalizeInstanceCount(undefined)).toBe(1);
  });

  it('NaN이면 1로 본다', () => {
    expect(normalizeInstanceCount(NaN)).toBe(1);
  });

  it('Infinity처럼 유한하지 않은 값이면 1로 본다', () => {
    expect(normalizeInstanceCount(Infinity)).toBe(1);
    expect(normalizeInstanceCount(-Infinity)).toBe(1);
  });

  it('0이면 1로 올린다', () => {
    expect(normalizeInstanceCount(0)).toBe(1);
  });

  it('음수면 1로 올린다', () => {
    expect(normalizeInstanceCount(-5)).toBe(1);
  });

  it('1 이상의 소수는 내림한다(올림 아님)', () => {
    expect(normalizeInstanceCount(5.9)).toBe(5);
  });

  it('1 미만의 소수(0.5)는 내림하면 0이라 1로 올린다', () => {
    expect(normalizeInstanceCount(0.5)).toBe(1);
  });

  it('정수는 그대로 둔다', () => {
    expect(normalizeInstanceCount(5)).toBe(5);
    expect(normalizeInstanceCount(1)).toBe(1);
  });
});
