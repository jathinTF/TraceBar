"use client";



import ph from "./product-hierarchy.module.css";

import { AttachmentsField } from "./AttachmentsField";

import { UrlsField } from "./UrlsField";



export type SubsystemFormValues = {

  name: string;

  code: string;

  partNumber: string;

  description: string;

  urls: string[];

  attachments: FileList | null;

};



export const emptySubsystemForm: SubsystemFormValues = {

  name: "",

  code: "",

  partNumber: "",

  description: "",

  urls: [""],

  attachments: null,

};



type SubsystemFieldsProps = {

  values: SubsystemFormValues;

  onChange: (next: SubsystemFormValues) => void;

};



export function SubsystemFields({ values, onChange }: SubsystemFieldsProps) {

  const set = (patch: Partial<SubsystemFormValues>) => onChange({ ...values, ...patch });



  return (

    <div className={ph.formGrid}>

      <label className={ph.field}>

        <span>Subsystem name *</span>

        <input value={values.name} onChange={(e) => set({ name: e.target.value })} required />

      </label>

      <label className={ph.field}>

        <span>Code *</span>

        <input value={values.code} onChange={(e) => set({ code: e.target.value })} required />

      </label>

      <label className={ph.field}>

        <span>Part number</span>

        <input value={values.partNumber} onChange={(e) => set({ partNumber: e.target.value })} />

      </label>

      <label className={`${ph.field} ${ph.formGridSingle}`}>

        <span>Description</span>

        <textarea value={values.description} onChange={(e) => set({ description: e.target.value })} />

      </label>

      <UrlsField urls={values.urls} onChange={(urls) => set({ urls })} />

      <AttachmentsField files={values.attachments} onChange={(attachments) => set({ attachments })} />

    </div>

  );

}

