import { firstName, renderEmail } from '@/lib/emailDesign';

/** Sent on sign-up, and again when someone tries to sign in before confirming. */
export function verificationEmail({ name, url }: { name?: string | null; url: string }) {
  return {
    subject: 'Confirm your email for Minutes',
    ...renderEmail({
      preheader: 'One step left: confirm your email address to start using Minutes.',
      eyebrow: 'Welcome to Minutes',
      heading: 'Confirm your email address',
      greeting: `Hello ${firstName(name)},`,
      blocks: [
        {
          kind: 'text',
          text: 'Thanks for creating a Minutes account. Confirm that this is your email address, then sign in to start your first workspace and invite the people you meet with.',
        },
      ],
      action: { label: 'Confirm my email', url, textLabel: 'Confirm your email' },
      note: 'This link works once and expires in one hour. If it expires, sign in again and we will send you a new one.',
      footer:
        "You received this because someone signed up for Minutes with this address. If it wasn't you, ignore this email: the account stays inactive without this step.",
    }),
  };
}

export function passwordResetEmail({ name, url }: { name?: string | null; url: string }) {
  return {
    subject: 'Reset your Minutes password',
    ...renderEmail({
      preheader: 'Use this link within the hour to choose a new password.',
      eyebrow: 'Account security',
      heading: 'Reset your password',
      greeting: `Hello ${firstName(name)},`,
      blocks: [
        {
          kind: 'text',
          text: 'We received a request to reset the password for your Minutes account. Choose a new one using the button below.',
        },
      ],
      action: { label: 'Choose a new password', url, textLabel: 'Reset your password' },
      note: 'This link works once and expires in one hour. Resetting your password signs you out of Minutes on every device.',
      footer: "If you didn't ask to reset your password, ignore this email. Your password stays the same.",
    }),
  };
}
