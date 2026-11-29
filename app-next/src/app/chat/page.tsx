import type { Metadata } from "next";
import { SimuladorChat } from "@/components/chat/simulador-chat";

export const metadata: Metadata = {
  title: "Chat del productor · Bolsa de cargas de los valles",
};

export default function PaginaChat() {
  return <SimuladorChat />;
}
