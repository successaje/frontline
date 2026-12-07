# X (Twitter) launch kit

Assets for the Frontline X account. The images are in this folder.

| Field | Value |
|---|---|
| Display name | Frontline |
| Handle (first that is free) | `@FrontlineXL`, `@frontline_xlayer`, `@usefrontline` |
| Profile picture | [x-avatar.png](x-avatar.png) (400x400) |
| Header | [x-header.png](x-header.png) (1500x500) |
| Location | X Layer |
| Website | https://frontline-xlayer.vercel.app |

## Bio (138/160)

DeFi frontends that can't be hijacked. Every release approved by a @TapeOutWorld circuit on X Layer, and verified before the wallet signs.

## Launch thread (pin the first post)

**1/5**

Attackers keep draining DeFi users without touching the contracts. They take over the website instead: the registrar, the DNS, the CDN.  
  
Frontline makes DeFi frontends that can't be hijacked. Built on X Layer with @TapeOutWorld.

**2/5**

How it works: a protocol's release rule is a TapeOut circuit on X Layer.  
  
2 of 3 team keys plus a 48-hour delay. All 3 together can ship a hotfix at once. A guardian can always veto.  
  
19 NAND gates, checked on all 32 inputs, so anyone can read exactly what the rule allows.

**3/5**

Every release is published to X Layer DeWEB under the circuit's own container, and the circuit is the only thing that can approve what gets written there.  
  
One stolen key is not enough. A hijacked domain is not enough.

**4/5**

For users: the wallet compares what the site serves with the approved release, read from two independent RPC operators.  
  
If the domain was hijacked, signing is blocked before you approve anything, and you get a link to the verified copy on DeWEB.

**5/5**

Demo (2:53): https://youtu.be/7gHSCzJPxmg  
Design a release rule: https://frontline-xlayer.vercel.app  
Code, MIT: https://github.com/successaje/frontline  
  
Built for X Layer TapeOut Accelerate.
