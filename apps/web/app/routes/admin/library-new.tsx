import { SITE } from "@aihot/industry/site";
import type { Route } from "./+types/library-new";
import { LibraryEditor } from "../../features/admin/LibraryEditor";

export const meta: Route.MetaFunction = () => [{ title: `新建文章 · ${SITE.nameZh}后台` }];

export default function AdminLibraryNewPage() {
  return <LibraryEditor article={null} />;
}
