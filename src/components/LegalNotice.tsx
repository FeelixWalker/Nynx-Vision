import { useRef } from "react";
import { Scale, X } from "lucide-react";
import "./LegalNotice.css";

export function LegalNotice({ className = "" }: { className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className={`legal-notice-trigger ${className}`} type="button" onClick={() => dialog.current?.showModal()} title="Unofficial app: legal notices">
      <Scale size={16} aria-hidden="true" /> Legal
    </button>
    <dialog className="legal-notice-dialog" ref={dialog} aria-labelledby="legal-notice-title">
      <header><h2 id="legal-notice-title">Legal Notices</h2><button type="button" aria-label="Close legal notices" onClick={() => dialog.current?.close()}><X size={18} /></button></header>
      <h3>Unofficial Community App</h3>
      <p>Nynx is an independent, unofficial community project. We are not affiliated with, endorsed by, sponsored by, or associated with PokeMMO, Nintendo, GAME FREAK, Creatures Inc., The Pokemon Company, or The Pokemon Company International.</p>
      <h3>Third-Party Rights</h3>
      <p>Pokemon and related names, characters, artwork, sprites, models, music, logos, and trademarks belong to their respective owners. PokeMMO names and materials belong to their respective owners. No ownership of third-party materials is claimed. References to these properties identify the games and information this companion relates to; this notice does not grant any license or permission to use them.</p>
      <h3>Use and External Services</h3>
      <p>You are responsible for complying with applicable law, PokeMMO rules, and the terms of any connected services. This app does not grant permission to obtain or distribute ROMs, game files, or other protected materials. No guarantee is made that every feature is permitted by a game's current rules. Check the applicable rules before use.</p>
      <p>Event feeds, game information, prices, notifications, timers, and other data may be delayed, incomplete, inaccurate, or unavailable. Verify important information independently. Third-party websites and services have their own terms and privacy policies; their availability and content are not controlled by this project.</p>
      <h3>Settings and Privacy</h3>
      <p>App preferences and user-entered data may be stored on your device. Features that connect to external services send the information needed for those requests. Backups or exports may contain personal settings or service credentials; review them before sharing. This notice is not a complete privacy policy.</p>
      <h3>No Warranty; Liability Limits</h3>
      <p>To the extent permitted by applicable law, the app is provided "as is" and "as available", without warranties, including merchantability, fitness for a particular purpose, and non-infringement. Availability, accuracy, compatibility, security, and uninterrupted operation are not guaranteed.</p>
      <p>To the extent permitted by applicable law, the project's developers and contributors are not liable for indirect, incidental, special, or consequential damages arising from use of the app, including loss of data or service access. Nothing in this notice excludes liability that cannot lawfully be excluded or limits mandatory consumer rights.</p>
      <h3>Rights Concerns and Contact</h3>
      <p>For rights concerns or requests to review or remove material, contact the maintainer through <a href="https://github.com/FeelixWalker" target="_blank" rel="noopener noreferrer">the maintainer's GitHub profile</a>. Identify the material, where it appears, and the basis of your concern. This is a contact route, not a statutory takedown procedure.</p>
      <p>Supporting development does not purchase rights to third-party intellectual property or imply endorsement by its owners. Third-party software remains subject to its own license terms.</p>
      <p><a href="https://pokemmo.com/en/tos/" target="_blank" rel="noopener noreferrer">PokeMMO Terms of Service</a> · <a href="https://www.pokemon.com/uk/legal/terms-of-use" target="_blank" rel="noopener noreferrer">Pokemon Terms of Use</a></p>
    </dialog>
  </>;
}
