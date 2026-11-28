import { NewExamForm } from "@/components/new-exam-form";
import { PageHeading } from "@/components/page-heading";

export default function NewExamPage() {
  return (
    <>
      <PageHeading title="Create new exam" description="Upload your material, then choose how many of each question type the AI should write." />
      <NewExamForm />
    </>
  );
}
