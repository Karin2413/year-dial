import { useEffect, useState } from 'react';

interface Category {
  id: string;
  title: string;
  description: string;
  version: number;
}

export function App() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/categories')
      .then((response) => response.json() as Promise<Category[]>)
      .then(setCategories)
      .catch(() => setError('The curator API is not running. Start it with npm run dev.'));
  }, []);

  return (
    <main>
      <h1>Year Dial curator</h1>
      {error && <p role="alert">{error}</p>}
      <ul>
        {categories?.map((category) => (
          <li key={category.id}>
            <strong>{category.title}</strong>: {category.description}
          </li>
        ))}
      </ul>
    </main>
  );
}
