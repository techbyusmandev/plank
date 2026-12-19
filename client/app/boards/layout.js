import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function BoardsLayout({ children }) {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;

  if (!token) {
    redirect("/login");
  }

  return children;
}
