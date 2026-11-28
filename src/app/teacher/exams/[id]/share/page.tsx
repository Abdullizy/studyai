import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { ShareManager } from "@/components/share-manager";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SharePage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: exam } = await supabase.from("exams").select("id, title, share_code, status, questions_per_student, closes_at").eq("id", params.id).maybeSingle();
  if (!exam) notFound();
  const { count } = await supabase.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", params.id);

  return (
    <>
      <Link href={exam.status === "draft" ? `/teacher/exams/${exam.id}/review` : "/teacher"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> {exam.status === "draft" ? "Back to the questions" : "Back to my exams"}
      </Link>
      <PageHeading
        title={exam.title}
        description="Share one link. Every student logs in with their serial number and password, and gets their own unique link and code."
        action={
          exam.status !== "draft" && (
            <Button asChild variant="outline">
              <Link href={`/teacher/exams/${exam.id}/results`}>Results</Link>
            </Button>
          )
        }
      />
      <div className="max-w-2xl">
        <ShareManager examId={exam.id} shareCode={exam.share_code as string} status={exam.status as "draft" | "published" | "closed"} questions={count ?? 0} perStudent={(exam.questions_per_student as number | null) ?? null} closesAt={(exam.closes_at as string | null) ?? null} />
      </div>
    </>
  );
}
