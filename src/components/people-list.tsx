import { removePerson } from "@/app/(private)/app/actions";
import { ActionButton } from "@/components/action-button";
import type { OfficeViewer } from "@/lib/auth/viewer";
import type { OfficeUser } from "@/lib/office/people";

export function PeopleList({ people, viewer }: { people: OfficeUser[]; viewer: OfficeViewer }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {people.map((person) => {
        const self = person.id === viewer.userId;
        return (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <span className="min-w-0 break-all text-base text-bright">
              {person.email}
              {self ? <span className="text-fog"> (you)</span> : null}
            </span>
            {viewer.suspended ? null : (
              <ActionButton
                action={removePerson.bind(null, person.id)}
                label="Remove"
                name={person.email}
                ask={{
                  title: self ? "Remove yourself?" : `Remove ${person.email}?`,
                  body: self
                    ? "You will be signed out. Someone else in your office would have to invite you back."
                    : "They lose access right away, but records they added stay. A crew link they have works until your office replaces it.",
                }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
