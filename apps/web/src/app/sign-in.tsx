import { Redirect } from "expo-router";

import { useSession } from "@zenite/core";

import { SignInScreen } from "@/screens/sign-in-screen";

export default function SignInRoute() {
  return useSession().status === "signed_in" ? <Redirect href="/" /> : <SignInScreen />;
}
