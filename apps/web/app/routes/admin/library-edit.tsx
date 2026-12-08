import { SITE } from "@aihot/industry/site";
import type { LibraryAdminDetail } from "@aihot/contracts/library";
import type { Route } from "./+types/library-edit";
import { LibraryEditor } from "../../features/admin/LibraryEditor";
import { adminGet } from "../../lib/admin.server";

export async function loader({ params, request }: Route.LoaderArgs) {
  return adminGet<LibraryAdminDetail>(request, `/api/admin/library/${params.id}`);
}

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.title ?? "文章"} · ${SITE.nameZh}后台` }];

export default function AdminLibraryEditPage({ loaderData }: Route.ComponentProps) {
  return <LibraryEditor article={loaderData} />;
}
