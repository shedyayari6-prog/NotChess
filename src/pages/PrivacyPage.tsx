```tsx
export function PrivacyPage() {
  return (
    <div className="space-y-4">
      <article lang="en" dir="ltr" className="panel space-y-2 p-5">
        <h1 className="font-display text-3xl text-gold">Privacy Policy</h1>
        <p>
          Last updated: 29 December 2026. This policy explains how NotChess
          handles information when you use our website, game and related
          services. Contact:{" "}
          <strong>
            <a className="underline" href="mailto:taqyeem.contact@gmail.com">
              taqyeem.contact@gmail.com
            </a>
          </strong>
        </p>

        <h2 className="font-display text-xl text-gold pt-3">1. Information We Collect</h2>
        <ul className="list-disc ps-5">
          <li>
            Account information: email address, authentication credentials
            (securely handled by our authentication provider), username,
            display name and avatar.
          </li>
          <li>
            Game information: player level, experience, statistics, match
            history, moves, armies, pieces, unlocked content, rewards and
            progression.
          </li>
          <li>
            Multiplayer information: information required to create and
            manage matches, join rooms and connect players.
          </li>
          <li>
            Chat information: messages sent through multiplayer rooms are
            transmitted in real time and are not stored in our application
            database.
          </li>
          <li>
            Device information: preferences, settings, puzzle progress and
            session information stored locally on your device.
          </li>
          <li>
            Technical information: IP addresses, browser information and
            connection logs that may be collected by our service providers
            for security and operational purposes.
          </li>
        </ul>

        <h2 className="font-display text-xl text-gold pt-3">2. How We Use Your Information</h2>
        <p>
          We use collected information to:
        </p>
        <ul className="list-disc ps-5">
          <li>Create and manage player accounts.</li>
          <li>Provide chess matches, multiplayer features and matchmaking.</li>
          <li>Save game progress, statistics, armies and unlocked content.</li>
          <li>Provide rankings, leaderboards and player profiles.</li>
          <li>Send account-related emails and important service notifications.</li>
          <li>Maintain security, prevent abuse and improve the game.</li>
        </ul>
        <p>
          We do not sell your personal information to third parties.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">3. Third-Party Services</h2>
        <p>
          NotChess uses third-party providers to operate its services:
        </p>
        <ul className="list-disc ps-5">
          <li>Supabase – authentication, accounts and database storage.</li>
          <li>Vercel – website hosting and delivery.</li>
          <li>Resend – account-related emails.</li>
          <li>Google Fonts – delivery of fonts used by the interface.</li>
          <li>Multiplayer server hosting provider – online matches and real-time game communication.</li>
        </ul>
        <p>
          These providers process information as necessary to provide their
          services. Depending on their infrastructure, information may be
          processed in countries other than your own.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">4. Information Visible to Other Players</h2>
        <p>
          NotChess includes online and social gameplay features. Other players
          may see your username, display name, avatar, public game statistics,
          rankings and information shared during matches or multiplayer rooms.
          Messages you send in a room are visible to participants in that room.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">5. Local Storage and Technical Data</h2>
        <p>
          NotChess may use browser storage and similar technologies to
          remember your settings, preferences, puzzle progress and login
          session. Our hosting and infrastructure providers may also use
          technical logs to maintain security, diagnose errors and ensure
          service availability.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">6. Data Retention and Account Deletion</h2>
        <p>
          Account and game information is retained while your account is
          active and as needed to operate the service. You can request access
          to, correction of or deletion of your personal information by
          contacting us.
        </p>
        <p>
          When an account deletion request is processed, associated personal
          information will be deleted or anonymized where reasonably possible,
          except where retention is necessary for security, legal or legitimate
          operational purposes.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">7. Security</h2>
        <p>
          We use appropriate technical and organizational measures to help
          protect account information and game data. However, no online
          service can guarantee absolute security.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">8. Changes to This Policy</h2>
        <p>
          We may update this Privacy Policy when our services or data
          practices change. Any updates will be published on this page,
          together with a revised update date.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">9. Contact</h2>
        <p>
          For questions, privacy requests or concerns regarding your
          information, contact us at:
          {" "}
          <a className="underline" href="mailto:taqyeem.contact@gmail.com">
            taqyeem.contact@gmail.com
          </a>
        </p>
      </article>

      <article lang="fr" dir="ltr" className="panel space-y-2 p-5">
        <h1 className="font-display text-3xl text-gold">
          Politique de confidentialité
        </h1>
        <p>
          Dernière mise à jour : 29 décembre 2026. Cette politique explique
          comment NotChess traite les informations lorsque vous utilisez
          notre site web, notre jeu et les services associés. Contact :
          {" "}
          <strong>
            <a className="underline" href="mailto:taqyeem.contact@gmail.com">
              taqyeem.contact@gmail.com
            </a>
          </strong>
        </p>

        <h2 className="font-display text-xl text-gold pt-3">1. Informations collectées</h2>
        <ul className="list-disc ps-5">
          <li>
            Compte : adresse e-mail, identifiants d'authentification
            (gérés de manière sécurisée par notre prestataire), nom
            d'utilisateur, pseudo et avatar.
          </li>
          <li>
            Jeu : niveau, expérience, statistiques, historique des parties,
            coups joués, armées, pièces, contenu débloqué et progression.
          </li>
          <li>
            Multijoueur : informations nécessaires à la création et à la
            gestion des parties, des salons et des connexions entre joueurs.
          </li>
          <li>
            Discussion : les messages envoyés dans les salons multijoueurs
            sont transmis en temps réel et ne sont pas enregistrés dans
            notre base de données.
          </li>
          <li>
            Appareil : préférences, paramètres, progression des puzzles et
            informations de session conservés localement.
          </li>
          <li>
            Données techniques : adresses IP, informations sur le navigateur
            et journaux de connexion pouvant être collectés par nos
            prestataires à des fins de sécurité et de fonctionnement.
          </li>
        </ul>

        <h2 className="font-display text-xl text-gold pt-3">2. Utilisation des informations</h2>
        <p>Nous utilisons ces informations pour :</p>
        <ul className="list-disc ps-5">
          <li>Créer et gérer les comptes des joueurs.</li>
          <li>Fournir les parties d'échecs, le multijoueur et le matchmaking.</li>
          <li>Sauvegarder la progression, les statistiques, les armées et le contenu débloqué.</li>
          <li>Gérer les classements et les profils des joueurs.</li>
          <li>Envoyer les e-mails liés aux comptes et les notifications importantes.</li>
          <li>Assurer la sécurité, prévenir les abus et améliorer le jeu.</li>
        </ul>
        <p>Nous ne vendons pas vos informations personnelles à des tiers.</p>

        <h2 className="font-display text-xl text-gold pt-3">3. Services tiers</h2>
        <p>NotChess utilise les prestataires suivants :</p>
        <ul className="list-disc ps-5">
          <li>Supabase – authentification, comptes et base de données.</li>
          <li>Vercel – hébergement et diffusion du site.</li>
          <li>Resend – envoi des e-mails liés aux comptes.</li>
          <li>Google Fonts – fourniture des polices utilisées dans l'interface.</li>
          <li>Hébergeur du serveur multijoueur – parties en ligne et communication en temps réel.</li>
        </ul>
        <p>
          Ces prestataires traitent les informations nécessaires à la
          fourniture de leurs services. Certaines données peuvent être
          traitées dans des pays autres que le vôtre.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">4. Informations visibles par les autres joueurs</h2>
        <p>
          NotChess propose des fonctionnalités multijoueurs et sociales.
          Les autres joueurs peuvent voir votre nom d'utilisateur, pseudo,
          avatar, statistiques publiques, classement et informations
          partagées pendant les parties ou dans les salons multijoueurs.
          Les messages envoyés dans un salon sont visibles par ses participants.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">5. Stockage local et données techniques</h2>
        <p>
          NotChess peut utiliser le stockage du navigateur et des technologies
          similaires pour conserver vos paramètres, préférences, progression
          des puzzles et session de connexion. Nos prestataires peuvent
          également conserver des journaux techniques pour assurer la
          sécurité, diagnostiquer les erreurs et maintenir le service.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">6. Conservation et suppression des données</h2>
        <p>
          Les informations du compte et du jeu sont conservées tant que
          votre compte est actif et dans la mesure nécessaire au
          fonctionnement du service. Vous pouvez demander l'accès, la
          rectification ou la suppression de vos informations en nous contactant.
        </p>
        <p>
          Lorsqu'une demande de suppression est traitée, les informations
          personnelles associées au compte sont supprimées ou anonymisées
          dans la mesure du possible, sauf si leur conservation est
          nécessaire pour des raisons de sécurité, légales ou opérationnelles.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">7. Sécurité</h2>
        <p>
          Nous appliquons des mesures techniques et organisationnelles
          appropriées pour protéger les comptes et les données du jeu.
          Toutefois, aucun service en ligne ne peut garantir une sécurité absolue.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">8. Modifications</h2>
        <p>
          Nous pouvons mettre à jour cette politique lorsque nos services
          ou nos pratiques de traitement des données évoluent. Toute
          modification sera publiée sur cette page avec une nouvelle date
          de mise à jour.
        </p>

        <h2 className="font-display text-xl text-gold pt-3">9. Contact</h2>
        <p>
          Pour toute question ou demande concernant vos données personnelles,
          contactez-nous à :
          {" "}
          <a className="underline" href="mailto:taqyeem.contact@gmail.com">
            taqyeem.contact@gmail.com
          </a>
        </p>
      </article>
    </div>
  )
}
```
