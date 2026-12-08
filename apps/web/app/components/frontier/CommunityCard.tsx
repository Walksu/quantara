import { Link } from "react-router";
import { useLocalize } from "../../i18n/use-locale";

export function CommunityCard({ isEn }: { isEn: boolean }) {
  const l = useLocalize();
  return (
    <div className="border border-line-strong bg-bg">
      {/* Dark network graph art header matching .ph-community-art */}
      <div className="relative h-[86px] overflow-hidden bg-[#0A0A0A] px-4 py-3">
        <svg className="h-full w-full" viewBox="0 0 260 66" fill="none" aria-hidden="true">
          <g stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="3 3">
            <line x1="36" y1="22" x2="130" y2="33" />
            <line x1="68" y1="50" x2="130" y2="33" />
            <line x1="126" y1="12" x2="130" y2="33" />
            <line x1="196" y1="18" x2="130" y2="33" />
            <line x1="222" y1="44" x2="130" y2="33" />
            <line x1="36" y1="22" x2="68" y2="50" />
            <line x1="196" y1="18" x2="222" y2="44" />
          </g>
          {/* Central paper icon */}
          <rect x="119" y="20" width="22" height="27" rx="2" fill="#FBFAF8" />
          <rect x="122" y="24" width="16" height="4" fill="#5B2FD6" />
          <rect x="122" y="31" width="16" height="2" fill="#DCD8D1" />
          <rect x="122" y="35" width="12" height="2" fill="#DCD8D1" />
          <rect x="122" y="39" width="14" height="2" fill="#DCD8D1" />
          {/* Researcher nodes */}
          <circle cx="36" cy="22" r="8" fill="#63557A" />
          <circle cx="36" cy="20" r="2.6" fill="#E9E4F5" />
          <circle cx="68" cy="50" r="8" fill="#465C75" />
          <circle cx="68" cy="48" r="2.6" fill="#DCE8F5" />
          <circle cx="126" cy="11" r="7" fill="#7D6B4A" />
          <circle cx="126" cy="9.5" r="2.3" fill="#F5ECD9" />
          <circle cx="196" cy="18" r="8" fill="#3F6B5B" />
          <circle cx="196" cy="16" r="2.6" fill="#DDF3EA" />
          <circle cx="222" cy="44" r="8" fill="#7A4C47" />
          <circle cx="222" cy="42" r="2.6" fill="#F6E2DF" />
        </svg>
      </div>
      <div className="p-4">
        <div className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent">
          {isEn ? "QUANTARA COMMUNITY" : "QUANTARA 研究社区"}
        </div>
        <h5 className="mt-2 font-serif text-[20px] leading-[1.2] text-ink">
          {isEn ? (
            <>
              Discuss and track papers and <em className="italic text-accent">research trends.</em>
            </>
          ) : (
            <>
              共同探讨与追踪前沿论文和<em className="italic text-accent">技术趋势。</em>
            </>
          )}
        </h5>
        <Link
          to={l("/council")}
          className="mt-4 flex w-full items-center justify-center border border-line-strong bg-ink px-4 py-2.5 text-[12.5px] font-medium text-bg transition-opacity hover:opacity-85"
        >
          {isEn ? "Join the Community" : "加入研究社区"}
        </Link>
      </div>
    </div>
  );
}
