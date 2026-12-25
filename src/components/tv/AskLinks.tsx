import { Button, Icon, NavigationLink as Link } from "@/components/ui";

export function AskRaceButton({ raceId, prompts }: { raceId: string; prompts?: string[] }) {
  return (
    <p id="ask-race" className="ask-race" data-ask-prompts={prompts?.length ? JSON.stringify(prompts) : undefined}>
      <Button variant="primary" href={`/ask?race=${encodeURIComponent(raceId)}`} data-ask="">Ask about this race</Button>
    </p>
  );
}

export function AskStarters({ prompts }: { prompts: string[] }) {
  return (
    <ul className="ask-rows">
      {prompts.map(text => (
        <li key={text}>
          <Link className="ask-row" href={`/ask?q=${encodeURIComponent(text)}`} data-ask="">
            <span>{text}</span>
            <Icon name="arrow" size="xs" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
