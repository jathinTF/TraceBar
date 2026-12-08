"use client";



import Link from "next/link";

import { FormEvent, useCallback, useState } from "react";

import { useRouter } from "next/navigation";

import { HomeShell } from "../../../HomeShell";

import { navigateHomeMenu } from "../../../navigateHomeMenu";

import homeStyles from "../../../page.module.css";

import ph from "../product-hierarchy.module.css";

import { buildProductFormData } from "../buildMasterFormData";

import { emptyProductForm, ProductFields, type ProductFormValues } from "../ProductFields";



export default function AddProductPage() {

  const router = useRouter();

  const [values, setValues] = useState<ProductFormValues>(emptyProductForm);

  const [error, setError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);



  const onMenu = useCallback(

    (label: string) => {

      navigateHomeMenu(router, label);

    },

    [router],

  );



  async function onSubmit(e: FormEvent) {

    e.preventDefault();

    setError(null);

    setBusy(true);

    try {

      const res = await fetch("/api/products", {

        method: "POST",

        body: buildProductFormData(values),

      });

      const data = (await res.json()) as { message?: string };

      if (!res.ok) {

        setError(data.message ?? "Could not save product.");

        return;

      }

      router.push("/home/masters/product");

    } finally {

      setBusy(false);

    }

  }



  return (

    <HomeShell selectedMenu="Product" onSelectMenu={onMenu}>

      <header className={homeStyles.pageIntro}>

        <span className={homeStyles.kicker}>Masters</span>

        <h2 className={homeStyles.pageTitle}>Add product</h2>

        <p className={homeStyles.pageLead}>Define an end item (top-level product) for the hierarchy.</p>

      </header>



      <form onSubmit={onSubmit}>

        {error ? <p className={ph.formError}>{error}</p> : null}

        <ProductFields values={values} onChange={setValues} />

        <div className={ph.modalActions} style={{ marginTop: 20, borderTop: 0, paddingTop: 8 }}>

          <Link href="/home/masters/product" className={ph.btnGhost} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>

            Cancel

          </Link>

          <button type="submit" className={ph.btnPrimary} disabled={busy}>

            {busy ? "Saving…" : "Create product"}

          </button>

        </div>

      </form>

    </HomeShell>

  );

}

