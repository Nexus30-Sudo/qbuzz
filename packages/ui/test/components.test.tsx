import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import {
  Alert,
  AppShell,
  Button,
  EmptyState,
  PageHeader,
  SelectField,
  TextField,
} from '../src/index';

/** Colour contrast is verified on tokens (jsdom cannot compute styles), everything else here. */
async function expectAccessible(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}

describe('Button', () => {
  it('disables itself and announces busy state while loading', async () => {
    const { container } = render(<Button loading>Save</Button>);
    const button = screen.getByRole('button', { name: /save/i });
    expect(button).toHaveProperty('disabled', true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    await expectAccessible(container);
  });

  it('defaults to type=button so it never submits forms by accident', () => {
    render(<Button>Click</Button>);
    expect(screen.getByRole('button').getAttribute('type')).toBe('button');
  });
});

describe('form fields', () => {
  it('connects label, hint and error to the input', async () => {
    const { container, rerender } = render(
      <TextField label="E-mail" hint="We never share it" type="email" />,
    );
    const input = screen.getByLabelText('E-mail');
    expect(document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'We never share it',
    );
    await expectAccessible(container);

    rerender(
      <TextField
        label="E-mail"
        hint="We never share it"
        error="Enter a valid e-mail"
        type="email"
      />,
    );
    const invalid = screen.getByLabelText('E-mail');
    expect(invalid.getAttribute('aria-invalid')).toBe('true');
    expect(
      document.getElementById(invalid.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe('Enter a valid e-mail');
  });

  it('renders an accessible select', async () => {
    const { container } = render(
      <SelectField
        label="Role"
        options={[
          { value: 'owner', label: 'Owner' },
          { value: 'cashier', label: 'Cashier' },
        ]}
      />,
    );
    expect(screen.getByLabelText('Role')).toBeTruthy();
    await expectAccessible(container);
  });
});

describe('feedback', () => {
  it('announces errors assertively and other messages politely', () => {
    render(
      <>
        <Alert tone="danger" title="Could not save" />
        <Alert tone="success" title="Saved" />
      </>,
    );
    expect(screen.getByRole('alert').textContent).toContain('Could not save');
    expect(screen.getByRole('status').textContent).toContain('Saved');
  });

  it('renders empty states with an action', async () => {
    const { container } = render(
      <EmptyState
        title="No locations yet"
        description="Add your first branch."
        action={<Button>Add location</Button>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'No locations yet' })).toBeTruthy();
    await expectAccessible(container);
  });
});

describe('AppShell', () => {
  it('marks the current page, offers a skip link and toggles the mobile menu', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AppShell
        productLabel="Business"
        nav={[
          { href: '/overview', label: 'Overview', current: true },
          { href: '/locations', label: 'Locations' },
        ]}
      >
        <PageHeader title="Overview" />
      </AppShell>,
    );
    expect(screen.getByText('Skip to content').getAttribute('href')).toBe('#main');
    expect(screen.getAllByRole('link', { name: 'Overview' })[0]?.getAttribute('aria-current')).toBe(
      'page',
    );
    const toggle = screen.getByRole('button', { name: 'Open menu' });
    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await expectAccessible(container);
  });
});
