"use client";

import { useState } from "react";
import Loader from "./Loader";

export default function LoaderWrapper() {
  const [loading, setLoading] = useState(true);

  return loading ? (
    <Loader finishLoading={() => setLoading(false)} />
  ) : null;
}