import {
  collectImages,
  DRIVER_DOCUMENT_FIELDS,
  VEHICLE_IMAGE_FIELDS,
  type AttachmentImage,
} from "@/lib/driver-attachments";
import { refToDocId } from "@/lib/firestore-ref";

/** Todos os dados do motorista e da viatura, para o modal de detalhes. */
export type DriverFullDetail = {
  userDocId: string;
  personal: {
    display_name: string;
    email: string;
    phone_number: string;
    IBAN: string;
    bilhete_numero: string;
    nome_empresa: string;
    sobre: string;
  };
  documents: AttachmentImage[];
  vehicle: {
    id: string | null;
    marca: string;
    modelo: string;
    anoFabrico: string;
    cor: string;
    matricula: string;
    categoria_descricao: string;
    categoria_id: string;
  };
  vehicleImages: AttachmentImage[];
};

/** Campos que o admin pode editar (texto). */
export type DriverEditInput = {
  personal?: Partial<DriverFullDetail["personal"]>;
  vehicle?: Partial<Omit<DriverFullDetail["vehicle"], "id" | "categoria_descricao">>;
};

export const PERSONAL_FIELDS: Array<{
  key: keyof DriverFullDetail["personal"];
  label: string;
  multiline?: boolean;
}> = [
  { key: "display_name", label: "Nome" },
  { key: "email", label: "Email" },
  { key: "phone_number", label: "Telefone" },
  { key: "IBAN", label: "IBAN" },
  { key: "bilhete_numero", label: "Nº do bilhete" },
  { key: "nome_empresa", label: "Nome da empresa" },
  { key: "sobre", label: "Sobre", multiline: true },
];

export const VEHICLE_TEXT_FIELDS: Array<{
  key: "marca" | "modelo" | "anoFabrico" | "cor" | "matricula";
  label: string;
}> = [
  { key: "marca", label: "Marca" },
  { key: "modelo", label: "Modelo" },
  { key: "anoFabrico", label: "Ano de fabrico" },
  { key: "cor", label: "Cor" },
  { key: "matricula", label: "Matrícula" },
];

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

export function mapDriverFullDetail(
  userDocId: string,
  user: Record<string, unknown>,
  vehicleId: string | null,
  vehicle: Record<string, unknown> | null,
): DriverFullDetail {
  const v = vehicle ?? {};
  return {
    userDocId,
    personal: {
      display_name: str(user.display_name),
      email: str(user.email),
      phone_number: str(user.phone_number),
      IBAN: str(user.IBAN),
      bilhete_numero: str(user.bilhete_numero),
      nome_empresa: str(user.nome_empresa),
      sobre: str(user.sobre),
    },
    // Seguro e licença já não são pedidos pela app: só aparecem se existirem.
    documents: collectImages(user, DRIVER_DOCUMENT_FIELDS).filter(
      (d) => d.url || !["seguro", "licenca_veiculo"].includes(d.key),
    ),
    vehicle: {
      id: vehicleId,
      marca: str(v.marca),
      modelo: str(v.modelo),
      anoFabrico: str(v.anoFabrico) || str(v.ano),
      cor: str(v.cor_texto) || str(v.cor),
      matricula: str(v.matricula) || str(user.matricula),
      categoria_descricao: str(v.categoria_descricao),
      categoria_id: refToDocId(v.categoria_ref) ?? "",
    },
    vehicleImages: collectImages(v, VEHICLE_IMAGE_FIELDS),
  };
}
