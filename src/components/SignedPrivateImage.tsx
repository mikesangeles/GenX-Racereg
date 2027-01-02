"use client";

import { useEffect, useState } from "react";
import { createSignedPrivateUrl } from "@/lib/data-service";

interface SignedPrivateImageProps {
  urlOrPath: string;
  alt: string;
  bucket?: "race-receipts" | "virtual-proofs";
  imgClassName?: string;
  loadingClassName?: string;
  fallbackText?: string;
  asLink?: boolean;
  linkClassName?: string;
  children?: React.ReactNode;
}

export function SignedPrivateImage({
  urlOrPath,
  alt,
  bucket = "race-receipts",
  imgClassName = "",
  loadingClassName = "w-full min-h-[240px] rounded-lg bg-paper-200 animate-pulse",
  fallbackText = "Could not load private image.",
  asLink = false,
  linkClassName = "",
  children
}: SignedPrivateImageProps) {
  const [signedUrl, setSignedUrl] = useState("");
  const [loading, setLoading] = useState(Boolean(urlOrPath));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!urlOrPath) {
      setSignedUrl("");
      setLoading(false);
      setFailed(false);
      return;
    }

    setLoading(true);
    setFailed(false);
    createSignedPrivateUrl(bucket, urlOrPath, 300)
      .then((url) => {
        if (active) setSignedUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bucket, urlOrPath]);

  if (loading) {
    return (
      <div className={loadingClassName} aria-label={`Loading ${alt}`} />
    );
  }

  if (failed || !signedUrl) {
    return (
      <div className="py-10 px-4 text-center text-xs text-rose-700 bg-rose-50 rounded-lg border border-rose-200 w-full space-y-2">
        <p>{fallbackText}</p>
        {signedUrl && (
          <a
            href={signedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block font-semibold underline text-rose-800 hover:text-rose-950"
          >
            Open / download raw file
          </a>
        )}
      </div>
    );
  }

  const img = (
    <img
      src={signedUrl}
      alt={alt}
      className={imgClassName}
      onError={() => setFailed(true)}
    />
  );

  if (asLink) {
    return (
      <a
        href={signedUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClassName}
      >
        {img}
        {children}
      </a>
    );
  }

  return (
    <>
      {img}
      {children}
    </>
  );
}
