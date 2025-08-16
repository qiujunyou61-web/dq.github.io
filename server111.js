const { execSync } = require('child_process');
const os = require('os');

async function checkEnvironment() {
  const problems = [];
  const isLocal = os.hostname().toLowerCase().indexOf("coze") === -1; // 简单判断是否本地运行

  // 1. 检查 Node 版本
  const nodeVersion = process.version;
  const major = parseInt(nodeVersion.replace('v', '').split('.')[0], 10);
  if (major < 18) {
    problems.push(`Node.js 版本过低（当前 ${nodeVersion}，建议 ≥ 18.0.0）`);
  }

  // 2. 检查 Playwright 是否已安装
  let playwrightInstalled = true;
  try {
    require.resolve('playwright');
  } catch {
    playwrightInstalled = false;
    problems.push(`未安装 Playwright`);
  }

  // 3. 检查浏览器是否可运行
  if (playwrightInstalled) {
    try {
      const { chromium } = require('playwright');
      await chromium.launch({ headless: true }).then(b => b.close());
    } catch (err) {
      problems.push(`Playwright 浏览器未下载或无法运行: ${err.message}`);
    }
  }

  // 自动安装缺失依赖（仅本地运行时）
  if (isLocal && problems.includes('未安装 Playwright')) {
    try {
      console.log("正在自动安装 Playwright...");
      execSync('npm install playwright', { stdio: 'inherit' });
      console.log("Playwright 安装完成");
      problems.splice(problems.indexOf('未安装 Playwright'), 1);
    } catch (err) {
      problems.push(`自动安装 Playwright 失败，请手动执行：npm install playwright`);
    }
  }

  return { problems, isLocal };
}

(async () => {
  try {
    // 检测运行环境
    const { problems, isLocal } = await checkEnvironment();
    if (problems.length > 0) {
      console.log(JSON.stringify({
        error: "运行环境检测失败",
        details: problems,
        hint: isLocal
          ? "请根据提示安装依赖后重试"
          : "这是云端环境，无法自动安装依赖，请在本地或部署环境中预先安装"
      }));
      process.exit(1);
    }

    // ====== 主逻辑 ======
    const { chromium } = require('playwright');

    const url = process.env.TARGET_URL;
    if (!url) {
      throw new Error("缺少 URL 参数，请输入 https:// 开头的有效网址");
    }
    if (!/^https:\/\/.+/i.test(url)) {
      throw new Error("请输入以 https:// 开头的有效网址");
    }

    // 启动浏览器（非 headless，方便手动登录）
    const browser = await chromium.launch({ headless: false });
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(url, { waitUntil: "domcontentloaded" });

    const loginBtn = await page.$('span.login-btn');
    if (loginBtn) {
      console.log("未登录，请在浏览器中完成登录...");
      try {
        await page.waitForSelector('span.login-btn', { state: 'detached', timeout: 300000 });
        console.log("登录成功！");
      } catch {
        throw new Error("登录超时（5 分钟内未完成登录）");
      }
    } else {
      console.log("已登录");
    }

    const cookies = await context.cookies();
    const cookieString = cookies.map(c => `${c.name}=${c.value}`).join("; ");
    console.log(JSON.stringify({ cookies: cookieString }));

  } catch (err) {
    console.error(JSON.stringify({ error: err.message }));
    process.exit(1);
  }
})();
