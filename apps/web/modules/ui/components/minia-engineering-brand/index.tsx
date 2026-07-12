"use client";

import Image from "next/image";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

type MiniaEngineeringBrandVariant = "auth" | "sidebar" | "compact";

interface MiniaEngineeringBrandProps {
  className?: string;
  variant?: MiniaEngineeringBrandVariant;
}

export const MiniaEngineeringBrand = ({ className, variant = "sidebar" }: MiniaEngineeringBrandProps) => {
  const { t } = useTranslation();
  const isCompact = variant === "compact";
  const isAuth = variant === "auth";

  return (
    <div
      className={cn("flex min-w-0 items-center", isAuth ? "flex-col gap-3 text-center" : "gap-2", className)}>
      <Image
        src="/branding/minia-engineering-seal.png"
        width={isAuth ? 80 : isCompact ? 32 : 36}
        height={isAuth ? 80 : isCompact ? 32 : 36}
        className={cn("shrink-0 object-contain", isAuth ? "size-20" : isCompact ? "size-8" : "size-9")}
        alt={t("branding.faculty_logo")}
      />
      {!isCompact && (
        <div className={cn("min-w-0", isAuth ? "space-y-1" : "leading-tight")}>
          <p className={cn("font-semibold text-[#206C68]", isAuth ? "text-base" : "text-[10px]")}>
            {t("branding.faculty_name")}
          </p>
          <p className={cn("text-slate-500", isAuth ? "text-xs" : "text-[9px]")}>{t("branding.slogan")}</p>
        </div>
      )}
    </div>
  );
};
