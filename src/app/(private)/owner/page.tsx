import type { Metadata } from "next";
import { addCompany, correctCompany, inviteToCompany, pauseCompany, removeFromCompany } from "@/app/(private)/owner/actions";
import { ActionButton } from "@/components/action-button";
import { FieldForm } from "@/components/field-form";
import { PrivateHeader } from "@/components/private-header";
import { RecordForm } from "@/components/record-form";
import { Badge, Card, Container, SkipLink } from "@/components/ui";
import { requireOwner } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { listCompanies } from "@/lib/office/companies";

export const metadata: Metadata = { title: "Companies: That’s Extra" };

export default async function OwnerPage() {
  const owner = await requireOwner();
  const companies = await listCompanies(getDb(), owner);
  return (
    <>
      <SkipLink />
      <PrivateHeader viewer={owner} />
      <Container className="flex-1 py-8">
        <main id="main" tabIndex={-1} className="max-w-3xl outline-none">
          <h1 tabIndex={-1} className="font-display text-2xl font-bold leading-tight text-bright">Companies</h1>
          <div className="mt-6">
            <FieldForm action={addCompany} name="name" label="Company name" button="Add company" maxLength={120} />
          </div>
          <ul className="mt-8 space-y-4">
            {companies.map((company) => (
              <li key={company.id}>
                <Card className="p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h2 className="min-w-0 break-words font-display text-lg font-semibold text-bright">{company.name}</h2>
                      <Badge tone={company.suspended ? "amber" : "neutral"}>{company.suspended ? "Paused" : "Active"}</Badge>
                    </div>
                    <ActionButton
                      key={String(company.suspended)}
                      action={pauseCompany.bind(null, company.id, !company.suspended)}
                      label={company.suspended ? "Restore" : "Pause"}
                      name={company.name}
                      ask={
                        company.suspended
                          ? undefined
                          : {
                              title: `Pause ${company.name}?`,
                              body: "They can read their records but not add to them.",
                            }
                      }
                    />
                  </div>
                  {company.officeUsers.length ? (
                    <ul className="my-4 divide-y divide-line border-y border-line">
                      {company.officeUsers.map(({ id, email }) => (
                        <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                          <span className="min-w-0 break-all text-sm text-bright">{email}</span>
                          <ActionButton
                            action={removeFromCompany.bind(null, company.id, id)}
                            label="Remove"
                            name={email}
                            ask={{
                              title: `Remove ${email}?`,
                              body: `They lose access right away, but records they added stay. A crew link they have works until the office replaces it.${
                                company.officeUsers.length === 1 ? ` Nobody else at ${company.name} has access.` : ""
                              }`,
                            }}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="my-4 text-sm text-fog">Nobody has access yet.</p>
                  )}
                  <FieldForm
                    action={inviteToCompany.bind(null, company.id)}
                    name="email"
                    type="email"
                    label="Give someone access"
                    button="Add"
                    maxLength={254}
                  />
                  <details className="mt-2">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-bright underline underline-offset-4">
                      Correct the name {company.name}
                    </summary>
                    <div className="mt-2">
                      <RecordForm
                        action={correctCompany.bind(null, company.id, company.name)}
                        button="Save the name"
                        keep
                        fields={[{ name: "name", label: "Company name", value: company.name, maxLength: 120 }]}
                      />
                    </div>
                  </details>
                </Card>
              </li>
            ))}
          </ul>
        </main>
      </Container>
    </>
  );
}
