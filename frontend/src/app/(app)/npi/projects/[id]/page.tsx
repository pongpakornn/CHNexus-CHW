import { Suspense } from "react";
import { ProjectPage } from "./_head/ProjectPage";

// NPI • <ProjectName> • project page (/npi/projects/<id>)
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  return (
    <Suspense>
      <ProjectPage key={n} id={n} />
    </Suspense>
  );
}
