import type { MessageContent } from "@/lib/snapshot-types";
import {
  bodySizeClass,
  nameSizeClass,
  pictureLineSizeClass,
  substituteName,
} from "@/lib/message-content";
import { Mono, Photo } from "./parts";

/**
 * Message takeover (R10): identical on all three screens for the whole window.
 * Two types. Message: logo, Title, Name (optional), divider, Message on the
 * bold gold brand page. Picture message: photo over the top 72%, dark green
 * caption below with an optional Title and one line. Older stored messages
 * render the same way (no title = no title line, no gap).
 */
export function MessageSlide({
  message,
  hotelName,
  logoUrl,
  tint,
}: {
  message: MessageContent;
  hotelName: string;
  logoUrl: string | null;
  tint: boolean;
}) {
  const title = (message.kicker ?? "").trim();
  const name = (message.name ?? "").trim();
  const body = substituteName(message.body ?? "", name);

  if (message.imageUrl) {
    const hasCaption = !!title || !!body;
    return (
      <div className={`picmsg${hasCaption ? "" : " full"}`}>
        <div className="pphoto">
          <Photo url={message.imageUrl} />
          {tint && <div className="tint"></div>}
        </div>
        {hasCaption && (
          <div className="pcap">
            {title && (
              <div className={`ptitle${title.length > 16 ? " t2" : ""}`}>{title}</div>
            )}
            {body && (
              <div className={`pline ${pictureLineSizeClass(body.length)}`}>{body}</div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="brandpg msgpg">
      <Mono
        className="bmono sm"
        logoUrl={logoUrl}
        letter={hotelName.toUpperCase().charAt(0)}
      />
      {title && <div className="mtitle">{title}</div>}
      {name && <div className={`mname ${nameSizeClass(name.length)}`}>{name}</div>}
      {(title || name) && body && <div className="bline"></div>}
      {body && <div className={`mbody ${bodySizeClass(body.length)}`}>{body}</div>}
    </div>
  );
}
