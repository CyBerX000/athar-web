export type Lang = "ar" | "en";
export type Bi = { ar: string; en: string };
export type Entry = "ad" | "cv";

export type Link = { name: string; url: string; inCv: boolean };
export type Education = { degree: Bi; school: Bi; year: string };
export type Experience = { title: Bi; org: Bi; from: string; to: string; current: boolean; details: Bi };
export type Certificate = { name: Bi; issuer: Bi; date: string; url: string };
export type Project = { name: Bi; role: Bi; url: string; desc: Bi; file: string };

export type CvData = {
  personal: { name: Bi; title: Bi; email: string; phone: string; city: Bi; linkedin: string };
  links: Link[];
  education: Education[];
  experience: Experience[];
  skills: Bi[];
  certificates: Certificate[];
  projects: Project[];
};

export type SectionId = "personal" | "edu" | "exp" | "skills" | "certs" | "proj";
export const SECTIONS: { id: SectionId; title: string }[] = [
  { id: "personal", title: "المعلومات الشخصية" },
  { id: "edu", title: "التعليم" },
  { id: "exp", title: "الخبرات" },
  { id: "skills", title: "المهارات" },
  { id: "certs", title: "الشهادات" },
  { id: "proj", title: "المشاريع" },
];

export type JobAd = {
  text: string;
  imagePath: string | null;
  org: string;
  title: string;
  requirements: string[];
  keywords: string[];
  lang: Lang;
  /** اسم الجهة والمسمى باللغتين (يُعبّأ تلقائياً) عشان ما يطلع عربي في النسخة الإنجليزية أو العكس */
  names?: { org: Bi; title: Bi };
};

export type Review = {
  ok: Partial<Record<SectionId, boolean>>;
  skipped: Partial<Record<SectionId, boolean>>;
  trOk: boolean;
  flags: Record<string, string>;
};

export type ChatMsg = { ai: boolean; t: string };

export type Docs = {
  summary: Bi;
  letter: { opening: Bi; body: Bi[]; closing: Bi };
};

/** نسخة محفوظة قبل كل تعديل، عشان «تراجع» */
export type Version = { at: string; label: string; cv: CvData; docs: Docs | null; template: Template; accent: string; ats: number | null };

export type Template = "modern" | "classic" | "compact" | "exec";

export type Pkg = {
  id: string;
  user_id: string;
  entry: Entry;
  job_ad: JobAd | null;
  src_lang: Lang;
  source_path: string | null;
  cv: CvData;
  review: Review;
  docs: Docs | null;
  template: Template;
  accent: string;
  ats: number | null;
  chats: { cv: ChatMsg[]; letter: ChatMsg[] };
  versions?: Version[];
  status: "draft" | "review" | "ready";
  downloaded: boolean;
  created_at: string;
  updated_at: string;
};
