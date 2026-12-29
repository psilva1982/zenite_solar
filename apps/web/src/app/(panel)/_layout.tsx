import { Redirect } from "expo-router";

import { useSession } from "@zenite/core";

import { PanelFrame } from "@/navigation/panel-frame";

export default function PanelLayout() {
  return useSession().status === "signed_in" ? <PanelFrame /> : <Redirect href="/sign-in" />;
}
