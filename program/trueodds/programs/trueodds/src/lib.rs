//! TrueOdds — binary prediction markets on Solana (devnet).
//!
//! Model: dynamic-parimutuel AMM with virtual reserves.
//! Each market holds virtual YES/NO reserves (start 1 SOL each) that set the
//! implied probability:  price(YES) = no_reserve / (yes_reserve + no_reserve).
//! Traders buy YES/NO shares with SOL; shares are accounted in Position PDAs
//! (no SPL mints — pure lamport accounting, minimal attack surface).
//! After `end_time` the market creator resolves YES/NO; winners claim a
//! pro-rata share of the whole real pool (yes_pool + no_pool).
//!
//! Side encoding: 0 = YES, 1 = NO (u8, so it can be used directly as a PDA seed).

use anchor_lang::prelude::*;

declare_id!("F9r3v7YsLeWJfs4L8ZXXED9Xh59Qiqkf5JwkjYCRxsnX");

/// Virtual liquidity seeded per side at market creation (1 SOL).
pub const VIRTUAL_RESERVE: u64 = 1_000_000_000;
/// Minimum buy/sell size: 0.001 SOL.
pub const MIN_TRADE_LAMPORTS: u64 = 1_000_000;
/// Max question length (bytes).
pub const MAX_QUESTION_LEN: usize = 200;

#[program]
pub mod trueodds {
    use super::*;

    /// Create a new binary market. Caller becomes the resolver.
    pub fn create_market(
        ctx: Context<CreateMarket>,
        seed: u64,
        question: String,
        end_time: i64,
    ) -> Result<()> {
        require!(question.len() <= MAX_QUESTION_LEN, TrueOddsError::QuestionTooLong);
        require!(!question.trim().is_empty(), TrueOddsError::QuestionEmpty);
        let now = Clock::get()?.unix_timestamp;
        require!(end_time > now, TrueOddsError::EndTimeInPast);

        let market = &mut ctx.accounts.market;
        let market_key = market.key();
        market.creator = ctx.accounts.creator.key();
        market.seed = seed;
        market.question = question;
        market.end_time = end_time;
        market.yes_reserve = VIRTUAL_RESERVE;
        market.no_reserve = VIRTUAL_RESERVE;
        market.yes_pool = 0;
        market.no_pool = 0;
        market.yes_shares = 0;
        market.no_shares = 0;
        market.resolved = false;
        market.outcome = false;
        market.bump = ctx.bumps.market;

        emit!(MarketCreated {
            market: market.key(),
            creator: market.creator,
            question: market.question.clone(),
            end_time,
        });
        Ok(())
    }

    /// Buy YES (side=0) or NO (side=1) shares with SOL.
    pub fn buy(ctx: Context<Trade>, side: u8, amount: u64) -> Result<()> {
        require!(side <= 1, TrueOddsError::InvalidSide);
        let is_no = side == 1;
        let market = &mut ctx.accounts.market;
        let market_key = market.key();
        require!(!market.resolved, TrueOddsError::AlreadyResolved);
        let now = Clock::get()?.unix_timestamp;
        require!(now < market.end_time, TrueOddsError::MarketClosed);
        require!(amount >= MIN_TRADE_LAMPORTS, TrueOddsError::AmountTooSmall);

        // price = other_reserve / (yes_reserve + no_reserve)
        // shares = amount * (yes_reserve + no_reserve) / other_reserve
        let (other_reserve, own_reserve) = if is_no {
            (market.yes_reserve, market.no_reserve)
        } else {
            (market.no_reserve, market.yes_reserve)
        };
        let total = (own_reserve as u128) + (other_reserve as u128);
        let shares = ((amount as u128) * total / (other_reserve as u128)) as u64;
        require!(shares > 0, TrueOddsError::ZeroShares);

        if is_no {
            market.no_reserve = market
                .no_reserve
                .checked_add(amount)
                .ok_or(TrueOddsError::Overflow)?;
            market.no_pool = market.no_pool.checked_add(amount).ok_or(TrueOddsError::Overflow)?;
            market.no_shares = market
                .no_shares
                .checked_add(shares)
                .ok_or(TrueOddsError::Overflow)?;
        } else {
            market.yes_reserve = market
                .yes_reserve
                .checked_add(amount)
                .ok_or(TrueOddsError::Overflow)?;
            market.yes_pool = market
                .yes_pool
                .checked_add(amount)
                .ok_or(TrueOddsError::Overflow)?;
            market.yes_shares = market
                .yes_shares
                .checked_add(shares)
                .ok_or(TrueOddsError::Overflow)?;
        }

        let position = &mut ctx.accounts.position;
        if !position.initialized {
            position.owner = ctx.accounts.trader.key();
            position.market = market.key();
            position.side = is_no;
            position.initialized = true;
            position.bump = ctx.bumps.position;
        }
        require!(position.side == is_no, TrueOddsError::SideMismatch);
        require!(position.owner == ctx.accounts.trader.key(), TrueOddsError::NotOwner);
        position.shares = position
            .shares
            .checked_add(shares)
            .ok_or(TrueOddsError::Overflow)?;

        // Move SOL trader -> market vault (after all state updates).
        anchor_lang::system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.trader.to_account_info(),
                    to: ctx.accounts.market.to_account_info(),
                },
            ),
            amount,
        )?;

        emit!(TradeEvent {
            market: market_key,
            trader: ctx.accounts.trader.key(),
            side,
            amount,
            shares,
            is_buy: true,
        });
        Ok(())
    }

    /// Sell `amount` shares back to the pool at the current price.
    pub fn sell(ctx: Context<Trade>, side: u8, amount: u64) -> Result<()> {
        require!(side <= 1, TrueOddsError::InvalidSide);
        let is_no = side == 1;
        let shares = amount;
        let market = &mut ctx.accounts.market;
        let market_key = market.key();
        require!(!market.resolved, TrueOddsError::AlreadyResolved);
        let now = Clock::get()?.unix_timestamp;
        require!(now < market.end_time, TrueOddsError::MarketClosed);

        let position = &mut ctx.accounts.position;
        require!(position.initialized, TrueOddsError::NoPosition);
        require!(position.side == is_no, TrueOddsError::SideMismatch);
        require!(position.owner == ctx.accounts.trader.key(), TrueOddsError::NotOwner);
        require!(shares > 0 && shares <= position.shares, TrueOddsError::InsufficientShares);

        // payout = shares * other_reserve / (yes_reserve + no_reserve)
        let (other_reserve, own_reserve) = if is_no {
            (market.yes_reserve, market.no_reserve)
        } else {
            (market.no_reserve, market.yes_reserve)
        };
        let total = (own_reserve as u128) + (other_reserve as u128);
        let payout = ((shares as u128) * (other_reserve as u128) / total) as u64;

        let pool = if is_no { market.no_pool } else { market.yes_pool };
        require!(payout <= pool, TrueOddsError::InsufficientPool);
        require!(payout > 0, TrueOddsError::ZeroPayout);

        if is_no {
            market.no_reserve = market
                .no_reserve
                .checked_sub(payout)
                .ok_or(TrueOddsError::Overflow)?;
            market.no_pool = market.no_pool.checked_sub(payout).ok_or(TrueOddsError::Overflow)?;
            market.no_shares = market
                .no_shares
                .checked_sub(shares)
                .ok_or(TrueOddsError::Overflow)?;
        } else {
            market.yes_reserve = market
                .yes_reserve
                .checked_sub(payout)
                .ok_or(TrueOddsError::Overflow)?;
            market.yes_pool = market
                .yes_pool
                .checked_sub(payout)
                .ok_or(TrueOddsError::Overflow)?;
            market.yes_shares = market
                .yes_shares
                .checked_sub(shares)
                .ok_or(TrueOddsError::Overflow)?;
        }
        position.shares = position
            .shares
            .checked_sub(shares)
            .ok_or(TrueOddsError::Overflow)?;

        // Payout moves lamports directly (system_program::transfer rejects
        // a `from` account that carries data, and the market PDA is
        // program-owned with data).
        let market_info = ctx.accounts.market.to_account_info();
        let trader_info = ctx.accounts.trader.to_account_info();
        **market_info.try_borrow_mut_lamports()? -= payout;
        **trader_info.try_borrow_mut_lamports()? += payout;

        emit!(TradeEvent {
            market: market_key,
            trader: ctx.accounts.trader.key(),
            side,
            amount: payout,
            shares,
            is_buy: false,
        });
        Ok(())
    }

    /// Resolve the market. Only the creator, only after end_time, only once.
    /// outcome: false = YES wins, true = NO wins (same encoding as side).
    pub fn resolve(ctx: Context<Resolve>, outcome: bool) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let market_key = market.key();
        require!(!market.resolved, TrueOddsError::AlreadyResolved);
        let now = Clock::get()?.unix_timestamp;
        require!(now >= market.end_time, TrueOddsError::TooEarlyToResolve);
        market.resolved = true;
        market.outcome = outcome;
        emit!(Resolved {
            market: market.key(),
            outcome,
        });
        Ok(())
    }

    /// Claim winnings after resolution. Winners split the whole real pool
    /// pro-rata by shares. Losers cannot claim.
    pub fn claim(ctx: Context<Claim>, side: u8) -> Result<()> {
        require!(side <= 1, TrueOddsError::InvalidSide);
        let is_no = side == 1;
        let market = &mut ctx.accounts.market;
        let market_key = market.key();
        require!(market.resolved, TrueOddsError::NotResolved);
        let position = &mut ctx.accounts.position;
        require!(position.initialized, TrueOddsError::NoPosition);
        require!(position.owner == ctx.accounts.claimer.key(), TrueOddsError::NotOwner);
        require!(!position.claimed, TrueOddsError::AlreadyClaimed);
        require!(position.side == is_no, TrueOddsError::SideMismatch);
        require!(position.side == market.outcome, TrueOddsError::NotWinner);
        require!(position.shares > 0, TrueOddsError::NoPosition);

        let winning_shares = if market.outcome {
            market.no_shares
        } else {
            market.yes_shares
        };
        require!(winning_shares > 0, TrueOddsError::NoWinners);
        let total_pool = (market.yes_pool as u128) + (market.no_pool as u128);
        let payout = ((position.shares as u128) * total_pool / (winning_shares as u128)) as u64;
        require!(payout > 0, TrueOddsError::ZeroPayout);

        position.claimed = true;
        position.shares = 0;

        // Payout moves lamports directly (system_program::transfer rejects
        // a `from` account that carries data, and the market PDA is
        // program-owned with data).
        let market_info = ctx.accounts.market.to_account_info();
        let claimer_info = ctx.accounts.claimer.to_account_info();
        **market_info.try_borrow_mut_lamports()? -= payout;
        **claimer_info.try_borrow_mut_lamports()? += payout;

        emit!(Claimed {
            market: market_key,
            claimer: ctx.accounts.claimer.key(),
            payout,
        });
        Ok(())
    }
}

// ---------------- Accounts ----------------

#[derive(Accounts)]
#[instruction(seed: u64, question: String, end_time: i64)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = Market::SIZE,
        seeds = [b"market", creator.key().as_ref(), &seed.to_le_bytes()],
        bump
    )]
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(side: u8, amount: u64)]
pub struct Trade<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(
        init_if_needed,
        payer = trader,
        space = Position::SIZE,
        seeds = [b"position", market.key().as_ref(), trader.key().as_ref(), &[side]],
        bump
    )]
    pub position: Account<'info, Position>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Resolve<'info> {
    #[account(mut, has_one = creator)]
    pub market: Account<'info, Market>,
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(side: u8)]
pub struct Claim<'info> {
    #[account(mut)]
    pub claimer: Signer<'info>,
    #[account(mut)]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        seeds = [b"position", market.key().as_ref(), claimer.key().as_ref(), &[side]],
        bump = position.bump
    )]
    pub position: Account<'info, Position>,
    pub system_program: Program<'info, System>,
}

// ---------------- State ----------------

#[account]
pub struct Market {
    pub creator: Pubkey,   // 32
    pub seed: u64,         // 8
    pub question: String,  // 4 + 200
    pub end_time: i64,     // 8
    pub yes_reserve: u64,  // 8
    pub no_reserve: u64,   // 8
    pub yes_pool: u64,     // 8
    pub no_pool: u64,      // 8
    pub yes_shares: u64,   // 8
    pub no_shares: u64,    // 8
    pub resolved: bool,    // 1
    pub outcome: bool,     // 1
    pub bump: u8,          // 1
}

impl Market {
    pub const SIZE: usize = 8 + 32 + 8 + (4 + MAX_QUESTION_LEN) + 8 + 8 * 6 + 1 + 1 + 1;
}

#[account]
pub struct Position {
    pub owner: Pubkey,       // 32
    pub market: Pubkey,      // 32
    pub side: bool,          // 1  (false = YES, true = NO)
    pub shares: u64,         // 8
    pub claimed: bool,       // 1
    pub initialized: bool,   // 1
    pub bump: u8,            // 1
}

impl Position {
    pub const SIZE: usize = 8 + 32 + 32 + 1 + 8 + 1 + 1 + 1;
}

// ---------------- Events ----------------

#[event]
pub struct MarketCreated {
    pub market: Pubkey,
    pub creator: Pubkey,
    pub question: String,
    pub end_time: i64,
}

#[event]
pub struct TradeEvent {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub side: u8,
    pub amount: u64,
    pub shares: u64,
    pub is_buy: bool,
}

#[event]
pub struct Resolved {
    pub market: Pubkey,
    pub outcome: bool,
}

#[event]
pub struct Claimed {
    pub market: Pubkey,
    pub claimer: Pubkey,
    pub payout: u64,
}

// ---------------- Errors ----------------

#[error_code]
pub enum TrueOddsError {
    #[msg("Question is too long (max 200 chars)")]
    QuestionTooLong,
    #[msg("Question is empty")]
    QuestionEmpty,
    #[msg("End time must be in the future")]
    EndTimeInPast,
    #[msg("Market is already resolved")]
    AlreadyResolved,
    #[msg("Market is closed for trading")]
    MarketClosed,
    #[msg("Amount is below the minimum (0.001 SOL)")]
    AmountTooSmall,
    #[msg("Trade would mint zero shares")]
    ZeroShares,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Position side does not match")]
    SideMismatch,
    #[msg("You do not own this position")]
    NotOwner,
    #[msg("No position found")]
    NoPosition,
    #[msg("Not enough shares to sell")]
    InsufficientShares,
    #[msg("Pool cannot cover this sale")]
    InsufficientPool,
    #[msg("Too early to resolve — market has not ended")]
    TooEarlyToResolve,
    #[msg("Market is not resolved yet")]
    NotResolved,
    #[msg("Winnings already claimed")]
    AlreadyClaimed,
    #[msg("This side lost — nothing to claim")]
    NotWinner,
    #[msg("No winning shares exist")]
    NoWinners,
    #[msg("Claim payout is zero")]
    ZeroPayout,
    #[msg("Invalid side (must be 0 = YES or 1 = NO)")]
    InvalidSide,
}
