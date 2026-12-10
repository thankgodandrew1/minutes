import type { GetServerSideProps } from 'next';
import Link from 'next/link';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { appOrigin, emailMode } from '@/lib/auth/config';
interface Message {
  to: string;
  subject: string;
  text: string;
  html: string | null;
  createdAt: string;
}
/** The link a test needs most: the first one in the message. */
const linkLabel = (subject: string) =>
  /^(Confirm|Verify)/.test(subject) ? 'Confirm email address' : /password/i.test(subject) ? 'Reset password' : 'Open link';
export default function DevelopmentInbox({
  messages,
}: {
  messages: Message[];
}) {
  return (
    <div className="mn-app mn-dev-inbox">
      <header>
        <h1>Development inbox</h1>
        <p>Local previews only. These messages have not been sent by email.</p>
        <Link href="/login">Back to sign in</Link>
      </header>
      {messages.length ? (
        messages.map((message, i) => (
          <article key={i}>
            <span>
              {new Date(message.createdAt).toLocaleString('en-GB', {
                timeZone: 'Africa/Lagos',
              })}
            </span>
            <h2>{message.subject}</h2>
            <p>To: {message.to}</p>
            {message.html ? (
              <>
                {/* Sandboxed: the email cannot run script or reach this page; links open in a new tab. */}
                <iframe
                  className="mn-dev-inbox-frame"
                  title={`Email: ${message.subject}`}
                  srcDoc={message.html}
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  referrerPolicy="no-referrer"
                />
                <details>
                  <summary>Plain-text version</summary>
                  <p>{message.text}</p>
                </details>
              </>
            ) : (
              message.text.split(/(https?:\/\/[^\s]+)/g).map((part, n) =>
                /^https?:\/\//.test(part) ? (
                  <a key={n} href={part} rel="noreferrer">
                    {linkLabel(message.subject)}
                  </a>
                ) : (
                  <p key={n}>{part}</p>
                )
              )
            )}
          </article>
        ))
      ) : (
        <article>
          <h2>Your inbox is empty.</h2>
          <p>
            Create an account or request a password reset to preview its email.
          </p>
        </article>
      )}
    </div>
  );
}
export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const loopback = ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(
    req.socket.remoteAddress || ''
  );
  if (
    process.env.NODE_ENV === 'production' ||
    emailMode() !== 'local' ||
    !loopback ||
    req.headers.host !== new URL(appOrigin()).host
  )
    return { notFound: true };
  const directory = path.join(process.cwd(), '.local-mail');
  let messages: Message[] = [];
  try {
    const files = (await readdir(directory))
      .filter((file) => /^\d+-[a-f0-9-]+\.json$/.test(file))
      .sort()
      .reverse()
      .slice(0, 20);
    messages = await Promise.all(
      files.map(async (file) => {
        const data = JSON.parse(
          await readFile(path.join(directory, file), 'utf8')
        );
        return {
          to: String(data.to),
          subject: String(data.subject),
          text: String(data.text),
          html: typeof data.html === 'string' ? data.html : null,
          createdAt: String(data.createdAt),
        };
      })
    );
  } catch {
    /* No outbox yet. */
  }
  return { props: { messages } };
};
