import { useId } from "react";

const icons = {
  knowledge: {
    start: "#7cafff",
    end: "#326de4",
    art: (
      <g fill="white">
        <path d="m7 15 15-7 15 7-15 7Z" fillOpacity=".55" />
        <path d="M7 17.5 21 24v13L7 30Z" fillOpacity=".72" />
        <path d="M23 24 37 17.5V30l-14 7Z" />
        <path d="m14 18.2 15-7 2.7 1.3-15 7Z" fill="#467bf0" />
      </g>
    ),
  },
  workshop: {
    start: "#a48bff",
    end: "#6842db",
    art: (
      <g fill="white">
        <rect x="9" y="9" width="11" height="11" rx="3.1" />
        <rect x="9" y="24" width="11" height="11" rx="3.1" opacity=".7" />
        <rect x="24" y="24" width="11" height="11" rx="3.1" />
        <path d="M29 6c1.6 6 2.5 7 8.4 8.5-5.9 1.6-6.8 2.4-8.4 8.5-1.6-6.1-2.5-6.9-8.5-8.5 6-1.5 6.9-2.5 8.5-8.5Z" />
      </g>
    ),
  },
  movie: {
    start: "#545270",
    end: "#1b1d32",
    art: (
      <g fill="white">
        <path fill="#bca7ff" d="M8 14.2 32 8q2-.4 2.4 1.8l.9 3.9-26 6.5Z" />
        <path d="m10 14 5.6-1.5 4.1 5-5.7 1.4Zm11-2.9 5.7-1.5 4.1 5-5.7 1.4Z" />
        <path d="M9 20h26v11q0 4-4 4H13q-4 0-4-4Z" opacity=".96" />
        <path d="M19.4 24.2q0-1.2 1-.7l6 3.2q1 .6 0 1.2l-6 3.4q-1 .5-1-.7Z" fill="#494363" />
      </g>
    ),
  },
  study: {
    start: "#42c7b4",
    end: "#078c82",
    art: (
      <g fill="white">
        <path d="M7 12c4-.7 9.5-.2 14 3v19C16.6 31 12 30 7 31Z" opacity=".76" />
        <path d="M37 12c-4.2-.7-9.5-.2-14 3v19c4.2-3 9-4 14-3Z" />
        <path d="M26 13.3V23l3-2.4 3 1.2V11.5" fill="#8be9cf" />
      </g>
    ),
  },
  story: {
    start: "#ffaf73",
    end: "#f06855",
    art: (
      <g fill="white">
        <path d="M11 33C12 15 19 8 35 8c-.6 6-1.5 10.3-5.5 14l-6.7.9 3.5 2.5q-5.1 4.9-13.4 5.1Z" />
        <path d="m10.5 34.7 14.3-15" stroke="#ff8769" strokeWidth="2" strokeLinecap="round" />
        <path d="m9 36 6-7" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
      </g>
    ),
  },
  debug: {
    start: "#717c98",
    end: "#33405b",
    art: (
      <g fill="white">
        <rect x="6.8" y="9.5" width="30.4" height="25" rx="5" fill="#111d38" opacity=".56" />
        <circle cx="11.5" cy="13.6" r="1.35" fill="#ff9c95" />
        <circle cx="16" cy="13.6" r="1.35" fill="#ffdc83" />
        <circle cx="20.5" cy="13.6" r="1.35" fill="#89ebc7" />
        <path
          d="m13.5 20 4.8 4.5-4.8 4.3M22 29h7"
          fill="none"
          stroke="#f2f6ff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    ),
  },
  design: {
    start: "#7d7ce9",
    end: "#4847c8",
    art: (
      <g fill="white">
        <path d="m7 28 15-8 15 8-15 8Z" opacity=".49" />
        <path d="m7 22 15-8 15 8-15 8Z" opacity=".7" />
        <path fillRule="evenodd" d="m7 16 15-8 15 8-15 8Zm8 0 7 4 7-4-7-4Z" />
      </g>
    ),
  },
  clip: {
    start: "#74bfe9",
    end: "#2788b4",
    art: (
      <g fill="white">
        <path d="M11 8h16l7 7v17q0 4-4 4H14q-4 0-4-4V12q0-4 1-4" />
        <path d="M26 8v8h8M16 22h12M16 27h9" strokeLinecap="round" fill="none" stroke="#49a0cd" strokeWidth="2" />
      </g>
    ),
  },
  notes: {
    start: "#f5be5e",
    end: "#db8a18",
    art: (
      <g fill="white">
        <rect x="11" y="8.5" width="23" height="27" rx="4" />
        <path d="M16 9v26M21 17h8M21 22h8" fill="none" stroke="#e7a332" strokeWidth="2" />
      </g>
    ),
  },
  trans: {
    start: "#6bcbac",
    end: "#148975",
    art: (
      <g fill="white">
        <path
          d="M9 12h15m-8-4v4M12 16q1 5 9 9m.5-13q-.5 9-12 14m10 8 7-18 7 18m-11-6h9"
          stroke="white"
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    ),
  },
};

export type ApplicationId = keyof typeof icons;

export function ApplicationIcon({ app }: { app: ApplicationId }) {
  const id = useId();
  const { start, end, art } = icons[app];
  return (
    <svg aria-hidden viewBox="0 0 44 44" className="size-10 shrink-0">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".5" y2="1">
          <stop stopColor={start} />
          <stop offset="1" stopColor={end} />
        </linearGradient>
      </defs>
      <rect x=".5" y=".5" width="43" height="43" rx="11.5" fill={"url(#" + id + ")"} />
      {art}
    </svg>
  );
}
