import { createFileRoute } from "@tanstack/react-router";
import { DesignEditor } from "@/components/admin/editor/DesignEditor";

export const Route = createFileRoute("/panel/$slug/editor")({ component: DesignEditor });
