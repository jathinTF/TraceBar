"use client";



import Link from "next/link";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { useParams, useRouter } from "next/navigation";

import { HomeShell } from "../../../../HomeShell";

import { navigateHomeMenu } from "../../../../navigateHomeMenu";

import homeStyles from "../../../../page.module.css";

import ph from "../../product-hierarchy.module.css";

import { uploadNewAttachments } from "../../buildMasterFormData";

import { urlsForSubmit } from "../../UrlsField";

import { emptyProductForm, ProductFields, type ProductFormValues } from "../../ProductFields";



type ExistingAttachment = {

  id: string;

  originalFilename: string;

};



export default function EditProductPage() {

  const router = useRouter();

  const params = useParams();

  const id = typeof params?.id === "string" ? params.id : "";



  const [values, setValues] = useState<ProductFormValues>(emptyProductForm);

  const [existingAttachments, setExistingAttachments] = useState<ExistingAttachment[]>([]);

  const [itemCode, setItemCode] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);

  const [loading, setLoading] = useState(true);



  const onMenu = useCallback(

    (label: string) => {

      navigateHomeMenu(router, label);

    },

    [router],

  );



  useEffect(() => {

    if (!id) {

      setLoadError("Missing product id.");

      setLoading(false);

      return;

    }

    let cancelled = false;

    (async () => {

      setLoading(true);

      setLoadError(null);

      try {

        const res = await fetch(`/api/products/${encodeURIComponent(id)}`);

        const data = (await res.json()) as ProductFormValues & {

          message?: string;

          itemCode?: string | null;

          urls?: string[];

          attachments?: ExistingAttachment[];

        };

        if (!res.ok) {

          if (!cancelled) {

            setLoadError(data.message ?? "Could not load product.");

          }

          return;

        }

        if (!cancelled) {

          setItemCode(

            data.itemCode != null && String(data.itemCode).trim() !== ""

              ? String(data.itemCode)

              : null,

          );

          const urls = Array.isArray(data.urls) && data.urls.length > 0 ? data.urls : [""];

          setValues({

            partNumber: String(data.partNumber ?? ""),

            name: String(data.name ?? ""),

            description: String(data.description ?? ""),

            urls,

            attachments: null,

          });

          setExistingAttachments(

            Array.isArray(data.attachments)

              ? data.attachments.map((a) => ({

                  id: String(a.id),

                  originalFilename: String(a.originalFilename ?? ""),

                }))

              : [],

          );

        }

      } catch {

        if (!cancelled) {

          setLoadError("Could not load product.");

        }

      } finally {

        if (!cancelled) {

          setLoading(false);

        }

      }

    })();

    return () => {

      cancelled = true;

    };

  }, [id]);



  async function onSubmit(e: FormEvent) {

    e.preventDefault();

    setError(null);

    setBusy(true);

    try {

      const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {

        method: "PATCH",

        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({

          partNumber: values.partNumber,

          name: values.name,

          description: values.description,

          urls: urlsForSubmit(values.urls),

        }),

      });

      const data = (await res.json()) as { message?: string };

      if (!res.ok) {

        setError(data.message ?? "Could not update product.");

        return;

      }

      const attachErr = await uploadNewAttachments(

        `/api/products/${encodeURIComponent(id)}/attachments`,

        values.attachments,

      );

      if (attachErr) {

        setError(attachErr);

        return;

      }

      router.push(`/home/masters/product/${id}/view`);

    } finally {

      setBusy(false);

    }

  }



  return (

    <HomeShell selectedMenu="Product" onSelectMenu={onMenu}>

      <header className={homeStyles.pageIntro}>

        <span className={homeStyles.kicker}>Masters</span>

        <h2 className={homeStyles.pageTitle}>Edit product</h2>

        <p className={homeStyles.pageLead}>Update end item master data.</p>

      </header>



      {loadError ? <p className={ph.formError}>{loadError}</p> : null}

      {loading ? <p className={ph.cellMuted}>Loading…</p> : null}



      {!loading && !loadError ? (

        <form onSubmit={onSubmit}>

          {itemCode ? (

            <p className={ph.cellMuted} style={{ marginBottom: 16 }}>

              TraceBar item code: <strong>{itemCode}</strong> (permanent)

            </p>

          ) : null}

          {existingAttachments.length > 0 ? (

            <p className={ph.cellMuted} style={{ marginBottom: 16 }}>

              {existingAttachments.length} existing attachment(s) — use View to download. New files below will be added.

            </p>

          ) : null}

          {error ? <p className={ph.formError}>{error}</p> : null}

          <ProductFields values={values} onChange={setValues} />

          <div className={ph.modalActions} style={{ marginTop: 20, borderTop: 0, paddingTop: 8 }}>

            <Link

              href={`/home/masters/product/${id}/view`}

              className={ph.btnGhost}

              style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}

            >

              Cancel

            </Link>

            <button type="submit" className={ph.btnPrimary} disabled={busy}>

              {busy ? "Saving…" : "Save changes"}

            </button>

          </div>

        </form>

      ) : null}

    </HomeShell>

  );

}

