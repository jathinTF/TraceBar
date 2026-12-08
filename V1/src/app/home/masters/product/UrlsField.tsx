"use client";

import ph from "./product-hierarchy.module.css";

type UrlsFieldProps = {
  urls: string[];
  onChange: (urls: string[]) => void;
  label?: string;
};

export function UrlsField({ urls, onChange, label = "URLs" }: UrlsFieldProps) {
  const rows = urls.length > 0 ? urls : [""];

  const setAt = (index: number, value: string) => {
    const next = [...rows];
    next[index] = value;
    onChange(next);
  };

  const removeAt = (index: number) => {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : [""]);
  };

  const addRow = () => onChange([...rows, ""]);

  return (
    <div className={`${ph.field} ${ph.formGridSingle}`}>
      <span>{label}</span>
      <ul className={ph.urlList} aria-label={label}>
        {rows.map((url, index) => (
          <li key={index} className={ph.urlListItem}>
            <input
              type="url"
              value={url}
              onChange={(e) => setAt(index, e.target.value)}
              placeholder="https://"
              aria-label={`${label} ${index + 1}`}
            />
            <button
              type="button"
              className={ph.urlRemoveBtn}
              onClick={() => removeAt(index)}
              disabled={rows.length === 1 && !url.trim()}
              aria-label="Remove URL"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={ph.urlAddBtn} onClick={addRow}>
        Add URL
      </button>
    </div>
  );
}

export function urlsForSubmit(urls: string[]): string[] {
  return urls.map((u) => u.trim()).filter(Boolean);
}
