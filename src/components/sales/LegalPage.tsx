import { LegalText } from "@/components/site/LegalText";
import { LEGAL_SINCE, legalText, PLATFORM_LEGAL } from "@/i18n/sales/platform-legal";
import { useSales } from "./context";
import { Shell } from "./Shell";
export function LegalPage({ doc }: { doc: keyof typeof PLATFORM_LEGAL }) {
  const { t, data } = useSales(), d = PLATFORM_LEGAL[doc];
  return <Shell><article className="sl-wrap lg-doc sl-legal" lang="es"><h1>{d.title}</h1>{t.legalNote && <p className="lg-since">{t.legalNote}</p>}<p className="lg-since">Vigente desde el {LEGAL_SINCE}</p><LegalText base="" text={legalText(d.text, data.legal)} /></article></Shell>;
}
