import { readLink } from "#lib/recipe-links.ts";
import styles from "./recipe-links.module.css";

/** Other pages about the recipe, such as a video. Each shows which site it leads to. */
export function RecipeLinks({ lines }: { lines: string[] }) {
  // Checked again, so that nothing but a web address can ever be a link.
  const links = lines.map(readLink).filter((link) => "url" in link);
  if (links.length === 0) return null;
  return (
    <ul aria-label="Links" className={styles.links}>
      {links.map(({ name, url, site }, index) => (
        <li key={index}>
          <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc" className={styles.link}>
            <bdi>{name ?? site}</bdi>
          </a>
          {name !== null && <span className={styles.site}>{site}</span>}
        </li>
      ))}
    </ul>
  );
}
