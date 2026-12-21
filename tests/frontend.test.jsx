// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('Backfund v6 React waitlist UI', () => {
  it('supports hero CTA role selection, Step 1 validation, conditional Other fields, Back preservation, and Investor count threshold', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, before: 6 })
    });

    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Connect with the right investor, or the right business.' })
    ).toBeInTheDocument();

    // Hero CTA selects Investor role
    await user.click(screen.getByRole('link', { name: 'I’m looking to invest' }));

    // Try continuing without name/email/consent
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Please enter your name.')).toBeInTheDocument();
    expect(
      screen.getByText('That email doesn’t look right. Check it and try again.')
    ).toBeInTheDocument();
    expect(screen.getByText('Please tick the box to agree before joining.')).toBeInTheDocument();

    // Fill Step 1
    await user.type(screen.getByLabelText('Full name'), 'Sonia Kulkarni');
    await user.type(screen.getByLabelText('Email'), 'sonia@example.com');
    await user.click(screen.getByLabelText(/I agree to Backfund storing the details I submit/i));
    await user.click(screen.getByLabelText(/18 or older and based in India/i));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Step 2 of 2 · Optional details')).toBeInTheDocument();

    // Select "Other" in Investor type -> "Please tell us which" appears; uncheck -> disappears
    const invTypeDetails = document.getElementById('invtype');
    await user.click(invTypeDetails.querySelector('summary'));
    await user.click(invTypeDetails.querySelector('input[value="Other"]'));
    const otherInput = screen.getByLabelText('Type of investor: your answer');
    expect(otherInput).toBeEnabled();
    await user.type(otherInput, 'Corporate CVC');

    await user.click(invTypeDetails.querySelector('input[value="Other"]'));
    expect(screen.getByLabelText('Type of investor: your answer')).toBeDisabled();

    await user.click(invTypeDetails.querySelector('input[value="Family office"]'));

    // Back preserves values
    await user.click(screen.getByRole('button', { name: '← Back to my details' }));
    expect(screen.getByLabelText('Full name')).toHaveValue('Sonia Kulkarni');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await user.selectOptions(
      screen.getByLabelText('What is the biggest problem with the businesses you see?'),
      'Too many pitches that don’t fit'
    );

    await user.click(screen.getByRole('button', { name: 'Join the waitlist' }));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const submittedBody = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(submittedBody.role).toBe('Investor');
    expect(submittedBody.name).toBe('Sonia Kulkarni');
    expect(submittedBody.investor_type).toEqual(['Family office']);
    expect(submittedBody.investor_type_other).toBeUndefined();
    expect(submittedBody.biggest_problem).toBe('Too many pitches that don’t fit');

    expect(await screen.findByText('You’re on the list.')).toBeInTheDocument();
    expect(screen.getByText('6 investors joined the waitlist before you.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Registration submitted' })).toBeInTheDocument();
  });

  it('allows skipping Step 2 and keeps entered values on submission error for retry', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ ok: false })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, before: 2 })
      });

    render(<App />);

    await user.type(screen.getByLabelText('Full name'), 'Devansh Gupta');
    await user.type(screen.getByLabelText('Email'), 'devansh@example.com');
    await user.click(screen.getByLabelText(/I agree to Backfund storing the details I submit/i));
    await user.click(screen.getByLabelText(/18 or older and based in India/i));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await user.type(screen.getByLabelText('City'), 'Bengaluru');
    await user.click(screen.getByRole('button', { name: 'Join without these details' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Something went wrong and your details weren’t saved.'
    );
    expect(screen.getByLabelText('City')).toHaveValue('Bengaluru');

    await user.click(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('You’re on the list.')).toBeInTheDocument();
    expect(screen.getByText('2 business owners joined the waitlist before you.')).toBeInTheDocument();
    // The original inline count remains hidden below its threshold.
    expect(document.getElementById('success-count')).toHaveAttribute('hidden');

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const skippedPayload = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(skippedPayload.city).toBeUndefined();
    const retriedPayload = JSON.parse(fetchSpy.mock.calls[1][1].body);
    expect(retriedPayload.city).toBe('Bengaluru');
  });
});
