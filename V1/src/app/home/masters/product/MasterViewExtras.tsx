"use client";

import detail from "../../transaction-detail.module.css";
import { hrefForUrl } from "@/lib/url-utils";

export type MasterAttachment = {
  id: string;
  originalFilename: string;
};

type UrlLinksProps = {
  urls: string[];
};

export function UrlLinks({ urls }: UrlLinksProps) {
  const list = urls.map((u) => u.trim()).filter(Boolean);
  if (list.length === 0) {
    return <>—</>;
  }
  return (
    <ul className={detail.attachmentUl}>
      {list.map((url, index) => (
        <li key={`${url}-${index}`} className={detail.attachmentLi}>
          <a href={hrefForUrl(url)} target="_blank" rel="noopener noreferrer">
            {url}
          </a>
        </li>
      ))}
    </ul>
  );
}

type MasterAttachmentsListProps = {
  attachments: MasterAttachment[];
  downloadHref: (attachmentId: string) => string;
};

export function MasterAttachmentsList({ attachments, downloadHref }: MasterAttachmentsListProps) {
  if (attachments.length === 0) {
    return <p className={detail.sectionLead}>No attachments.</p>;
  }
  return (
    <ul className={detail.attachmentUl}>
      {attachments.map((a) => (
        <li key={a.id} className={detail.attachmentLi}>
          <a href={downloadHref(a.id)} target="_blank" rel="noopener noreferrer">
            {a.originalFilename}
          </a>
        </li>
      ))}
    </ul>
  );
}
