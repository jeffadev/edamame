import { createFileRoute } from "@tanstack/react-router"

import { NoPeaSelected } from "@/features/peas/pea-list"

export const Route = createFileRoute("/")({ component: NoPeaSelected })
