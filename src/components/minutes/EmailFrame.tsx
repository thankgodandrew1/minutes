import { useRef, useState } from 'react';

/**
 * Shows a designed email exactly as it is sent. Sandboxed without scripts, so the email cannot run
 * anything; same-origin only so the frame can grow to the email's height. Links open in a new tab.
 */
export default function EmailFrame({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(520);
  return (
    <iframe
      ref={ref}
      className="mn-email-frame"
      title={title}
      srcDoc={html}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      style={{ height }}
      onLoad={() => {
        const body = ref.current?.contentDocument?.body;
        if (body) setHeight(Math.min(Math.max(body.scrollHeight + 4, 240), 1400));
      }}
    />
  );
}
