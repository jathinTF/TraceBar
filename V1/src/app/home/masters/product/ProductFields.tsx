"use client";



import ph from "./product-hierarchy.module.css";

import { AttachmentsField } from "./AttachmentsField";

import { UrlsField } from "./UrlsField";



export type ProductFormValues = {

  partNumber: string;

  name: string;

  description: string;

  urls: string[];

  attachments: FileList | null;

};



export const emptyProductForm: ProductFormValues = {

  partNumber: "",

  name: "",

  description: "",

  urls: [""],

  attachments: null,

};



type ProductFieldsProps = {

  values: ProductFormValues;

  onChange: (next: ProductFormValues) => void;

};



export function ProductFields({ values, onChange }: ProductFieldsProps) {

  const set = (patch: Partial<ProductFormValues>) => onChange({ ...values, ...patch });



  return (

    <div className={ph.formGrid}>

      <label className={`${ph.field} ${ph.formGridSingle}`}>

        <span>Product name *</span>

        <input value={values.name} onChange={(e) => set({ name: e.target.value })} required />

      </label>

      <label className={`${ph.field} ${ph.formGridSingle}`}>

        <span>Product code *</span>

        <input value={values.partNumber} onChange={(e) => set({ partNumber: e.target.value })} required />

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

