import type { Metadata } from "next";
import { invitePerson } from "@/app/(private)/app/actions";
import { FieldForm } from "@/components/field-form";
import { OfficeFrame } from "@/components/office-frame";
import { PeopleList } from "@/components/people-list";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { listPeople } from "@/lib/office/people";

export const metadata: Metadata = { title: "People: That’s Extra" };

export default async function PeoplePage() {
  const viewer = await requireOffice();
  return (
    <OfficeFrame viewer={viewer} title="People">
      <PeopleList people={await listPeople(getDb(), viewer)} viewer={viewer} />
      {viewer.suspended ? null : (
        <div className="mt-8 max-w-md">
          <FieldForm action={invitePerson} name="email" type="email" label="Email of someone in your office" button="Add them" maxLength={254} />
        </div>
      )}
    </OfficeFrame>
  );
}
