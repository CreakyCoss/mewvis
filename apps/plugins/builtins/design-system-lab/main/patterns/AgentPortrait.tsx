import { useId } from "react";
import { Avatar } from "design-system/components/ui/avatar";

const faces = [
  {
    name: "赤狐",
    start: "#ffedcf",
    end: "#ffc790",
    art: (
      <g>
        <path fill="#e98439" d="M12 47Q16 40 28 40t16 7l3 9H9Z" />
        <path fill="#fcf1dc" d="m20 43 8 11 8-11Z" />
        <path fill="#ed843e" d="M11 24Q8 16 11 7q8 1 13 9h8q5-8 13-9 3 9 0 17l5 11-10 5-12 6-12-6-10-5Z" />
        <path d="M13 12q4 1 7 6l-6 4Zm30 0q-4 1-7 6l6 4Z" fill="#773e41" />
        <path d="M8 32q10-6 20 4 10-10 20-4l2 4Q38 45 28 46 18 45 6 36Z" fill="#fffaeb" />
        <path fill="#42292b" d="M24.6 34.8q3.4-1.8 6.8 0 0 3.1-3.4 3.4-3.4-.3-3.4-3.4Z" />
        <path d="M25 39q3 2 6 0" fill="none" stroke="#974e34" strokeWidth="1.2" />
        <ellipse cx="20.1" cy="27.8" rx="2" ry="2.8" fill="#382a30" />
        <ellipse cx="35.9" cy="27.8" rx="2" ry="2.8" fill="#382a30" />
        <path d="m17 23 4-1m14 0 4 1" stroke="#fbcd8a" strokeWidth="1.7" strokeLinecap="round" />
      </g>
    ),
  },
  {
    name: "小机器人",
    start: "#dff3ff",
    end: "#95c5ff",
    art: (
      <g>
        <path d="M13 59V47q3-7 15-7t15 7v12" fill="#377cd9" />
        <path d="M20 45h16l2 11H18Z" fill="#f5fcff" />
        <circle cx="28" cy="51" r="2.7" fill="#3981e3" />
        <path d="M28 10v7" stroke="#31537e" strokeWidth="2.2" />
        <circle cx="28" cy="8.5" r="3" fill="#4580e0" />
        <rect x="5" y="24" width="46" height="12" rx="4" fill="#3572cc" />
        <rect x="9" y="16" width="38" height="28" rx="11" fill="#4076ae" opacity=".4" />
        <rect x="9" y="14" width="38" height="28" rx="11" fill="#f8fbff" />
        <rect x="13" y="20" width="30" height="17" rx="7.8" fill="#1b3358" />
        <path d="M21.7 26v4m12.6-4v4" stroke="#8aeaff" strokeWidth="3.1" strokeLinecap="round" />
        <path d="M25.5 31.5q2.5 2 5 0" stroke="#8aeaff" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <rect x="22" y="16" width="12" height="1.8" rx="1" fill="#c6dcff" />
      </g>
    ),
  },
  {
    name: "白鸮",
    start: "#eee6ff",
    end: "#bba7f8",
    art: (
      <g>
        <path d="M7 10q5 .2 11 5 10-3 20 0 6-4.8 11-5l-3 12q6 11-3 25l-7 10H18l-6-10Q4 32 10 22Z" fill="#6954a8" />
        <ellipse cx="28" cy="46" rx="14" ry="13" fill="#dad1ff" />
        <path d="m22 45 2 2 2-2m4 0 2 2 2-2m-8 6 2 2 2-2" stroke="#a192d4" strokeWidth="1.4" fill="none" />
        <path d="M9 23q6-12 19 0 13-12 19 0 4 10-6 16-5 3-13 3t-13-3Q5 33 9 23Z" fill="#fffaf5" />
        <g fill="#f8ecdc" stroke="#493d75" strokeWidth="1.5">
          <circle cx="19.3" cy="28" r="8" />
          <circle cx="36.7" cy="28" r="8" />
        </g>
        <g fill="#332947">
          <circle cx="20.7" cy="28" r="4.4" />
          <circle cx="35.3" cy="28" r="4.4" />
        </g>
        <g fill="#fff">
          <circle cx="22" cy="26.4" r="1.6" />
          <circle cx="36.6" cy="26.4" r="1.6" />
        </g>
        <path d="m24 33 4-3 4 3-4 5Z" fill="#f5a63b" />
      </g>
    ),
  },
  {
    name: "熊猫",
    start: "#dbf7e9",
    end: "#85d1bc",
    art: (
      <g>
        <path d="M8 58Q9 40 28 40t20 18" fill="#243439" />
        <path d="M15 55Q18 41 28 41t13 14" fill="#fbfdf4" />
        <g fill="#223133">
          <circle cx="14" cy="15" r="8" />
          <circle cx="42" cy="15" r="8" />
        </g>
        <path d="M8 31q0-20 20-20t20 20q0 14-20 14T8 31Z" fill="#fffef8" />
        <g fill="#2a363a">
          <ellipse transform="rotate(32 19 28)" cx="19" cy="28" rx="5.3" ry="7.4" />
          <ellipse transform="rotate(-32 37 28)" cx="37" cy="28" rx="5.3" ry="7.4" />
          <ellipse cx="28" cy="34" rx="3" ry="2" />
        </g>
        <g fill="white">
          <circle cx="20.1" cy="26.8" r="1.6" />
          <circle cx="35.9" cy="26.8" r="1.6" />
        </g>
        <path d="M25 37q3 3 6 0" stroke="#485358" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <path d="m17 43 11 4 11-4v7l-11-2-11 2Z" fill="#18a68b" />
      </g>
    ),
  },
  {
    name: "橘猫",
    start: "#ffe4e0",
    end: "#ffa69d",
    art: (
      <g>
        <path fill="#fff0d1" d="M13 60V48q1-7 15-7t15 7v12" />
        <path fill="#e05b56" d="m16 42 13 2 11-2-2 6H18Z" />
        <path fill="#ffbb61" d="M9 27q0-9 2-19 8 2 12 8 5-1 10 0 4-6 12-8 2 10 2 19 3 17-19 17T9 27Z" />
        <path fill="#d67b42" d="m14 14 5 4-6 4Zm28 0-5 4 6 4ZM22 16l2 5 1-5 3 7 3-7 1 5 2-5q-6-2-12 0Z" />
        <path d="M15 37q0-8 13-8t13 8q-4 7-13 7t-13-7Z" fill="#fff8e9" />
        <path d="M15 29q3-5 6 0m14 0q3-5 6 0" stroke="#5e3a2e" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <path d="M25 33h6l-3 3Z" fill="#9d4c43" />
        <path
          d="M23 37q2 3 5-1 3 4 5 1M9 32l7 1m-8 4 8-1m31-4-7 1m8 4-8-1"
          stroke="#855045"
          strokeWidth="1.2"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M17 9Q21 2 31 4l4 5q-7 4-21 5-3-2 3-5Z" fill="#d74253" />
      </g>
    ),
  },
  {
    name: "宇航员",
    start: "#c9edfc",
    end: "#8cb3e5",
    art: (
      <g>
        <path d="M9 57q1-15 19-15t19 15" fill="#f4f9ff" />
        <rect x="4" y="23" width="48" height="13" rx="5" fill="#657a9e" />
        <circle cx="28" cy="26.8" r="20.3" fill="#f9fdff" />
        <rect x="13" y="16" width="30" height="23" rx="11" fill="#2f5272" />
        <rect x="15" y="18" width="26" height="19" rx="9" fill="#273653" />
        <path d="M18 25q2-5 8-5" fill="none" stroke="#7ba9d6" strokeWidth="2" strokeLinecap="round" />
        <circle cx="23" cy="29" r="2" fill="#a3e9fe" />
        <circle cx="33" cy="29" r="2" fill="#a3e9fe" />
        <path d="m32 12 3 1m-14 0 3-1" stroke="#bbcbd7" strokeLinecap="round" strokeWidth="2" />
        <path d="M21 55v-4h14v4" fill="#7897c2" />
        <path d="m44 4 1.5 4.5L50 10l-4.5 1.5L44 16l-1.5-4.5L38 10l4.5-1.5Z" fill="#fffed2" />
      </g>
    ),
  },
] as const;

export const portraits = faces.map((face) => face.name);

export function AgentPortrait({ index }: { index: number }) {
  const id = useId();
  const { start, end, art } = faces[index] ?? faces[0];
  return (
    <Avatar aria-hidden className="size-11 overflow-hidden">
      <svg viewBox="0 0 56 56" className="size-full">
        <defs>
          <linearGradient id={id} x1=".3" y1="0" x2=".7" y2="1">
            <stop stopColor={start} />
            <stop offset="1" stopColor={end} />
          </linearGradient>
        </defs>
        <circle cx="28" cy="28" r="28" fill={"url(#" + id + ")"} />
        {art}
      </svg>
    </Avatar>
  );
}
