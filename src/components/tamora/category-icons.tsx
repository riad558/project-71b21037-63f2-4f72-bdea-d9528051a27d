import {
  Briefcase,
  Code2,
  FileSearch,
  GraduationCap,
  Hammer,
  Languages,
  Megaphone,
  Palette,
  PenLine,
  Scale,
  Sparkles,
  Truck,
  Video,
} from "lucide-react";
import type { ReactNode } from "react";
import type { CategoryKey } from "@/lib/categories";

export const CATEGORY_ICONS: Record<CategoryKey, ReactNode> = {
  design: <Palette />,
  writing: <PenLine />,
  translation: <Languages />,
  development: <Code2 />,
  marketing: <Megaphone />,
  video: <Video />,
  data: <FileSearch />,
  consulting: <Briefcase />,
  legal: <Scale />,
  tutoring: <GraduationCap />,
  home: <Hammer />,
  errands: <Truck />,
  other: <Sparkles />,
};
