import { describe, expect, it } from 'vitest';
import {
  averageLabel,
  barWidth,
  capitalise,
  FEEDBACK_PERIODS,
  linkHost,
  listQuery,
  recommendShares,
  scoreLabel,
  summaryQuery,
} from '../lib/feedback';

const all = { period: '30d' as const, locationId: '', campaignId: '' };

describe('feedback filters', () => {
  it('offers the four periods the API knows, 30 days among them', () => {
    expect(FEEDBACK_PERIODS.map((period) => period.value)).toEqual(['7d', '30d', '90d', 'all']);
  });

  it('asks the summary only for the filters chosen', () => {
    expect(summaryQuery(all)).toBe('period=30d');
    expect(summaryQuery({ period: '7d', locationId: 'loc-1', campaignId: 'camp-1' })).toBe(
      'period=7d&locationId=loc-1&campaignId=camp-1',
    );
  });

  it('adds stars, comments and a page size for the list', () => {
    expect(listQuery(all, 0, false)).toBe('period=30d&limit=25');
    expect(listQuery({ ...all, locationId: 'loc-2' }, 1, true)).toBe(
      'period=30d&locationId=loc-2&rating=1&withComment=true&limit=25',
    );
  });
});

describe('feedback summary', () => {
  it('splits the recommend answers into whole percents that add up to 100', () => {
    expect(
      recommendShares({ answered: 102, promoters: 61, passives: 26, detractors: 15, score: 45 }),
    ).toEqual({ would: 60, maybe: 25, wouldNot: 15 });
    const thirds = recommendShares({
      answered: 3,
      promoters: 1,
      passives: 1,
      detractors: 1,
      score: 0,
    });
    expect(thirds.would + thirds.maybe + thirds.wouldNot).toBe(100);
    expect(
      recommendShares({ answered: 0, promoters: 0, passives: 0, detractors: 0, score: null }),
    ).toEqual({ would: 0, maybe: 0, wouldNot: 0 });
  });

  it('writes the score with its sign, using a real minus', () => {
    expect(scoreLabel(45)).toBe('+45');
    expect(scoreLabel(-12)).toBe('−12');
    expect(scoreLabel(0)).toBe('0');
  });

  it('shows the average to one decimal', () => {
    expect(averageLabel(4.3)).toBe('4.3');
    expect(averageLabel(4)).toBe('4.0');
  });

  it('turns counts into bar widths', () => {
    expect(barWidth(78, 128)).toBe(61);
    expect(barWidth(0, 0)).toBe(0);
  });

  it('starts list times with a capital and names review pages by their host', () => {
    expect(capitalise('today, 4:12 pm')).toBe('Today, 4:12 pm');
    expect(linkHost('https://g.page/r/demo-cafe/review')).toBe('g.page');
    expect(linkHost('not a link')).toBe('not a link');
  });
});
