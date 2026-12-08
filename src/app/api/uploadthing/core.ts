import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { auth } from "@/auth";
import { getEffectiveBrand } from "@/lib/effective-brand";

const f = createUploadthing();

export const ourFileRouter = {
  // Rota existente do editor (NAO MEXER)
  imageUploader: f({ image: { maxFileSize: "4MB" } })
    .middleware(async ({ req }) => {
      const session = await auth();
      if (!session) throw new UploadThingError("Unauthorized");
      return { userId: session.user?.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return { url: file.url };
    }),

  // Rota: upload em massa de assets da marca
  brandAssetsUploader: f({
    image: {
      maxFileSize: "8MB",
      maxFileCount: 20,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth();

      if (!session?.user) {
        throw new UploadThingError("Unauthorized");
      }

      // brand_admin na propria marca OU super_admin atuando numa marca
      const { brandId, canAct } = await getEffectiveBrand();

      if (!canAct || !brandId) {
        throw new UploadThingError("Sem permissao para subir assets");
      }

      return {
        userId: session.user.id,
        brandId: brandId,
      };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return {
        url: file.url,
        name: file.name,
        size: file.size,
        brandId: metadata.brandId,
        uploadedBy: metadata.userId,
      };
    }),

  // Rota: upload de logos da marca (1 arquivo por vez, aceita SVG)
  brandLogosUploader: f({
    image: {
      maxFileSize: "4MB",
      maxFileCount: 1,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth();

      if (!session?.user) {
        throw new UploadThingError("Unauthorized");
      }

      const { brandId, canAct } = await getEffectiveBrand();

      if (!canAct || !brandId) {
        throw new UploadThingError("Sem permissao para subir logos");
      }

      return {
        userId: session.user.id,
        brandId: brandId,
      };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return {
        url: file.url,
        name: file.name,
        size: file.size,
        brandId: metadata.brandId,
      };
    }),

  // Rota: upload de vetores SVG da marca
  brandSvgsUploader: f({
    "image/svg+xml": {
      maxFileSize: "2MB",
      maxFileCount: 10,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth();

      if (!session?.user) {
        throw new UploadThingError("Unauthorized");
      }

      const { brandId, canAct } = await getEffectiveBrand();

      if (!canAct || !brandId) {
        throw new UploadThingError("Sem permissao para subir vetores");
      }

      return {
        userId: session.user.id,
        brandId: brandId,
      };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return {
        url: file.url,
        name: file.name,
        size: file.size,
        brandId: metadata.brandId,
        uploadedBy: metadata.userId,
      };
    }),

  // Rota: thumbnail de templates (gerado automaticamente ao salvar template)
  templateThumbnailUploader: f({
    image: {
      maxFileSize: "2MB",
      maxFileCount: 1,
    },
  })
    .middleware(async ({ req }) => {
      const session = await auth();

      if (!session?.user) {
        throw new UploadThingError("Unauthorized");
      }

      // Aceita brandId proprio (vendedor/admin) OU marca atuada (super_admin)
      const { brandId } = await getEffectiveBrand();
      const effectiveBrandId = brandId || session.user.brandId;

      if (!effectiveBrandId) {
        throw new UploadThingError("Marca nao identificada");
      }

      return {
        userId: session.user.id,
        brandId: effectiveBrandId,
      };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return {
        url: file.url,
        brandId: metadata.brandId,
      };
    }),

  // Rota: laminas de template multipagina (1 imagem por pagina, ao salvar)
  // Mesma regra de acesso do thumbnail; aceita varias imagens num envio.
  templatePageUploader: f({
    image: {
      maxFileSize: "2MB",
      maxFileCount: 30,
    },
  })
    .middleware(async () => {
      const session = await auth();

      if (!session?.user) {
        throw new UploadThingError("Unauthorized");
      }

      const { brandId } = await getEffectiveBrand();
      const effectiveBrandId = brandId || session.user.brandId;

      if (!effectiveBrandId) {
        throw new UploadThingError("Marca nao identificada");
      }

      return {
        userId: session.user.id,
        brandId: effectiveBrandId,
      };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      return {
        url: file.url,
        brandId: metadata.brandId,
      };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;