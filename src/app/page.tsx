import { getAllBlogPosts } from "@/lib/blog";
import PortfolioShell from "@/components/PortfolioShell";

export default function HomePage() {
  const posts = getAllBlogPosts();
  return <PortfolioShell posts={posts} />;
}
