import React, { useState, type JSX } from "react";
import { SHELF_BOOKS, type ShelfBook } from "@site/src/data/bookshelf";
import { PanelActions, PanelHeading, PanelLink, PanelTitle } from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import styles from "./back-panels.module.css";

/** Every book on the shelf. A pressed one comes out of its place. */
export default function ShelfPanel({ act }: PanelProps): JSX.Element {
  const [shown, setShown] = useState<ShelfBook | null>(null);
  const show = (book: ShelfBook): void => {
    const next = book === shown ? null : book;
    setShown(next);
    act(`show:${next?.id ?? ""}`);
  };
  const list = (books: readonly ShelfBook[]): JSX.Element => (
    <ul className={styles.books}>
      {books.map((book) => (
        <li key={book.id}>
          <button type="button" className={styles.book} aria-pressed={book === shown} onClick={() => show(book)}>
            <strong>{book.title}</strong>
            <span>{book.author}</span>
          </button>
          {book === shown && book.notes ? (
            <PanelActions>
              <PanelLink to={book.notes} strong>
                Read my notes
              </PanelLink>
            </PanelActions>
          ) : null}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <PanelTitle note="Pick one to take it off the shelf.">Books</PanelTitle>
      {list(SHELF_BOOKS.filter((b) => !b.manga))}
      <PanelHeading>Manga and art books</PanelHeading>
      {list(SHELF_BOOKS.filter((b) => b.manga))}
      <PanelActions>
        <PanelLink to="/blog/Books/">Book Reviews</PanelLink>
      </PanelActions>
    </>
  );
}
