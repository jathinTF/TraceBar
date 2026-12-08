"use client";

import ph from "./product-hierarchy.module.css";

type AttachmentsFieldProps = {
  files: FileList | null;
  onChange: (files: FileList | null) => void;
};

function SelectedFilesList({ files }: { files: FileList | null }) {
  if (!files?.length) {
    return null;
  }
  return (
    <ul className={ph.selectedFileList} aria-label="Selected files">
      {Array.from(files).map((f, i) => (
        <li key={`${f.name}-${i}-${f.size}`}>{f.name}</li>
      ))}
    </ul>
  );
}

export function AttachmentsField({ files, onChange }: AttachmentsFieldProps) {
  return (
    <label className={`${ph.field} ${ph.formGridSingle}`}>
      <span>Attachments</span>
      <input
        type="file"
        multiple
        onChange={(e) => onChange(e.target.files)}
        aria-describedby="attachments-hint"
      />
      <span id="attachments-hint" className={ph.fieldHint}>
        You can select multiple files. Each file must be under 20 MB.
      </span>
      <SelectedFilesList files={files} />
    </label>
  );
}

export function appendAttachments(fd: FormData, files: FileList | null, fieldName = "attachments") {
  if (!files?.length) {
    return;
  }
  for (const f of Array.from(files)) {
    fd.append(fieldName, f);
  }
}
