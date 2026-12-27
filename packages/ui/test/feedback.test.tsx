import { WHEEL_STYLES, type CampaignAppearance, type CustomerFeedback } from '@qbuzz/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FEEDBACK_COMMENT_LIMIT, VisitFeedback, type FeedbackAnswers } from '../src/games';
import { contrastRatio, PREVIEW_BRAND_COLORS, stageThemeFor } from '../src/spin-wheel';

const effects: CampaignAppearance['effects'] = {
  lights: true,
  confetti: true,
  sound: true,
  vibration: true,
};
const royal: CampaignAppearance = { style: 'royal', effects };
const REVIEW = 'https://reviews.example.com/demo-cafe';

/** The card as the customer page uses it: feedback becomes what the server stored. */
function Harness({
  appearance = royal,
  reviewUrl = REVIEW,
  send,
}: {
  appearance?: CampaignAppearance;
  reviewUrl?: string | null;
  send: (answers: FeedbackAnswers) => Promise<CustomerFeedback>;
}) {
  const [feedback, setFeedback] = useState<CustomerFeedback | null>(null);
  return (
    <VisitFeedback
      appearance={appearance}
      businessName="Demo Cafe"
      feedback={feedback}
      reviewUrl={reviewUrl}
      onSend={async (answers) => setFeedback(await send(answers))}
    />
  );
}

const checked = (element: HTMLElement) => (element as HTMLInputElement).checked;

const stored = (answers: FeedbackAnswers): CustomerFeedback => ({
  rating: answers.rating,
  recommend: answers.recommend ?? null,
  comment: answers.comment ?? null,
  createdAt: '2026-12-28T05:00:00.000Z',
});

describe('VisitFeedback', () => {
  it('asks for stars first, then offers the optional questions', async () => {
    const user = userEvent.setup();
    render(<Harness send={(answers) => Promise.resolve(stored(answers))} />);
    expect(screen.getByRole('heading', { name: 'How was your visit?' })).toBeTruthy();
    expect(screen.getByText(/only Demo Cafe’s team reads it/)).toBeTruthy();
    expect(screen.getByText('Tap a star to start. Everything else is optional.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send to Demo Cafe' })).toBeNull();

    await user.click(screen.getByRole('radio', { name: '4 stars, good' }));
    expect(checked(screen.getByRole('radio', { name: '4 stars, good' }))).toBe(true);
    expect(screen.getByText('Good')).toBeTruthy();
    expect(screen.getByRole('group', { name: /Would you recommend us to a friend/ })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /Anything to tell the team/ })).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Send to Demo Cafe' }).disabled,
    ).toBe(false);
  });

  it('sends only what was answered, trimmed, and then thanks the customer', async () => {
    const user = userEvent.setup();
    const send = vi.fn((answers: FeedbackAnswers) => Promise.resolve(stored(answers)));
    render(<Harness send={send} />);
    await user.click(screen.getByRole('radio', { name: '5 stars, excellent' }));
    await user.click(screen.getByRole('radio', { name: '9' }));
    await user.type(
      screen.getByRole('textbox', { name: /Anything to tell the team/ }),
      '  Lovely filter coffee  ',
    );
    expect(screen.getByText(`24/${FEEDBACK_COMMENT_LIMIT}`)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Send to Demo Cafe' }));

    expect(send).toHaveBeenCalledWith({ rating: 5, recommend: 9, comment: 'Lovely filter coffee' });
    const thanks = await screen.findByRole('heading', { name: 'Thanks for telling us' });
    expect(document.activeElement).toBe(thanks);
    expect(screen.getByRole('img', { name: '5 of 5 stars' })).toBeTruthy();
    expect(screen.getByText('Would recommend us: 9 of 10')).toBeTruthy();
    expect(screen.getByText('“Lovely filter coffee”')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send to Demo Cafe' })).toBeNull();
  });

  it('lets the recommend answer be cleared, and leaves skipped questions out', async () => {
    const user = userEvent.setup();
    const send = vi.fn((answers: FeedbackAnswers) => Promise.resolve(stored(answers)));
    render(<Harness send={send} />);
    await user.click(screen.getByRole('radio', { name: '2 stars, fair' }));
    await user.click(screen.getByRole('radio', { name: '3' }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(checked(screen.getByRole('radio', { name: '3' }))).toBe(false);
    await user.type(screen.getByRole('textbox', { name: /Anything to tell the team/ }), '   ');
    await user.click(screen.getByRole('button', { name: 'Send to Demo Cafe' }));
    expect(send).toHaveBeenCalledWith({ rating: 2 });
    expect(await screen.findByRole('img', { name: '2 of 5 stars' })).toBeTruthy();
    expect(screen.queryByText(/Would recommend us/)).toBeNull();
  });

  it('keeps the answers and says what went wrong when sending fails', async () => {
    const user = userEvent.setup();
    const send = vi
      .fn<(answers: FeedbackAnswers) => Promise<CustomerFeedback>>()
      .mockRejectedValueOnce(
        new Error('You seem to be offline. Check your connection, then send again.'),
      )
      .mockImplementation((answers) => Promise.resolve(stored(answers)));
    render(<Harness send={send} />);
    await user.click(screen.getByRole('radio', { name: '3 stars, okay' }));
    await user.type(screen.getByRole('textbox', { name: /Anything to tell the team/ }), 'Busy');
    await user.click(screen.getByRole('button', { name: 'Send to Demo Cafe' }));

    expect((await screen.findByRole('alert')).textContent).toContain('You seem to be offline');
    expect(checked(screen.getByRole('radio', { name: '3 stars, okay' }))).toBe(true);
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Anything to tell the team/ }).value,
    ).toBe('Busy');
    await user.click(screen.getByRole('button', { name: 'Send to Demo Cafe' }));
    expect(await screen.findByRole('heading', { name: 'Thanks for telling us' })).toBeTruthy();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('stops at the comment limit', async () => {
    const user = userEvent.setup();
    render(<Harness send={(answers) => Promise.resolve(stored(answers))} />);
    await user.click(screen.getByRole('radio', { name: '1 star, poor' }));
    const box = screen.getByRole('textbox', { name: /Anything to tell the team/ });
    expect(box.getAttribute('maxlength')).toBe(String(FEEDBACK_COMMENT_LIMIT));
  });

  it('shows feedback already given on an earlier visit to this page, without moving focus', () => {
    render(
      <VisitFeedback
        appearance={royal}
        businessName="Demo Cafe"
        feedback={{ rating: 4, recommend: null, comment: null, createdAt: '2026-12-28T05:00:00Z' }}
        reviewUrl={null}
        onSend={() => Promise.resolve()}
      />,
    );
    const thanks = screen.getByRole('heading', { name: 'Thanks for telling us' });
    expect(document.activeElement).not.toBe(thanks);
    expect(screen.getByRole('img', { name: '4 of 5 stars' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'How was your visit?' })).toBeNull();
  });

  it('offers the same review link before and after feedback, opening it safely in a new tab', async () => {
    const user = userEvent.setup();
    render(<Harness send={(answers) => Promise.resolve(stored(answers))} />);
    const before = screen.getByRole('link', { name: /Write a review/ });
    expect(before.getAttribute('href')).toBe(REVIEW);
    expect(before.getAttribute('target')).toBe('_blank');
    expect(before.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText(/nothing to do with your prize/)).toBeTruthy();

    await user.click(screen.getByRole('radio', { name: '1 star, poor' }));
    await user.click(screen.getByRole('button', { name: 'Send to Demo Cafe' }));
    await screen.findByRole('heading', { name: 'Thanks for telling us' });
    expect(screen.getByRole('link', { name: /Write a review/ }).getAttribute('href')).toBe(REVIEW);
  });

  it('offers no review link when the branch has none, or when it is not an https address', () => {
    const { rerender } = render(
      <Harness reviewUrl={null} send={(answers) => Promise.resolve(stored(answers))} />,
    );
    expect(screen.queryByRole('link', { name: /Write a review/ })).toBeNull();
    rerender(
      <Harness
        reviewUrl="javascript:alert(1)"
        send={(answers) => Promise.resolve(stored(answers))}
      />,
    );
    expect(screen.queryByRole('link', { name: /Write a review/ })).toBeNull();
  });

  it('has no accessibility problems, in the question and the thanks', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness send={(answers) => Promise.resolve(stored(answers))} />);
    await user.click(screen.getByRole('radio', { name: '4 stars, good' }));
    let found = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(found.violations).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Send to Demo Cafe' }));
    await screen.findByRole('heading', { name: 'Thanks for telling us' });
    found = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(found.violations).toEqual([]);
  });

  it("keeps the card's text readable on every style's solid card colours", () => {
    for (const style of WHEEL_STYLES) {
      const stage = stageThemeFor(style, PREVIEW_BRAND_COLORS);
      const [background, text] = stage.card;
      // The card's text sits on its lightest or darkest end: check both ends of a gradient.
      const ends = background.match(/#[0-9a-f]{6}/gi) ?? [];
      for (const end of ends) {
        expect(contrastRatio(text, end), `${style} ${end}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
