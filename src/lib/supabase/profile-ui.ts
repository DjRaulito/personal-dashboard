import { cache } from "react";
import { createClient } from "./server";

/** Menú y apariencia del usuario. Una sola consulta por petición aunque se pida varias veces. */
export const getProfileUi = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("nav, appearance").maybeSingle();
  return data;
});
